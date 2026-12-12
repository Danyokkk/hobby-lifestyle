import "server-only";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { db, goal, milestone, practice, profile, type LibraryItem, type Resource } from "@hobby/db";
import { aiSettings, streamResponse } from "@/server/ai/openai";
import { essentialsFor, withEssentials } from "./essentials";
import { youtubeId } from "@/lib/utils";

/**
 * The goal's learning library: free courses, YouTube lessons and channels a professional coach
 * would hand you, found with web search and checked link by link. The best videos also go to the
 * lessons of the week they fit.
 */

const KINDS = new Set<LibraryItem["kind"]>(["course", "video", "channel", "article", "app", "book"]);
const running = new Map<string, Promise<LibraryItem[]>>();

/** Builds the library once per goal at a time; later callers share the same run. */
export function ensureLibrary(goalId: string, opts: { force?: boolean } = {}): Promise<LibraryItem[]> {
  const key = goalId;
  const existing = running.get(key);
  if (existing) return existing;
  const job = build(goalId, opts.force ?? false).finally(() => running.delete(key));
  running.set(key, job);
  return job;
}

export function libraryRunning(goalId: string) {
  return running.has(goalId);
}

async function build(goalId: string, force: boolean): Promise<LibraryItem[]> {
  const [g] = await db().select().from(goal).where(eq(goal.id, goalId));
  if (!g) return [];
  const [p] = await db().select({ lang: profile.lang }).from(profile).where(eq(profile.userId, g.userId));
  const lang = p?.lang === "ru" ? "ru" : "en";
  // The stored library holds what the web search found; the checked essentials (Lichess for chess…) lead it on every read.
  const full = (items: LibraryItem[]) => withEssentials(g.hobby, items, lang);
  if (!force && g.libraryAt && g.library.length) return full(g.library);
  // Without the AI there is no web search: the essentials alone, at once.
  if (!(await aiSettings()).key) {
    await db().update(goal).set({ libraryAt: new Date() }).where(eq(goal.id, g.id));
    return full([]);
  }
  const ms = await db().select({ week: milestone.week, title: milestone.title }).from(milestone).where(eq(milestone.goalId, g.id)).orderBy(asc(milestone.week));

  // The same goal in the same language was researched recently (demo accounts, popular goals): reuse it.
  if (!force) {
    const twin = await db()
      .select({ library: goal.library, libraryAt: goal.libraryAt })
      .from(goal)
      .innerJoin(profile, eq(profile.userId, goal.userId))
      .where(and(eq(goal.hobby, g.hobby), eq(goal.target, g.target), eq(goal.level, g.level), eq(goal.weeks, g.weeks), eq(profile.lang, lang), gt(goal.libraryAt, new Date(Date.now() - 7 * 86400_000))))
      .orderBy(desc(goal.libraryAt))
      .limit(1);
    if (twin[0]?.library.length) {
      await db().update(goal).set({ library: twin[0].library, libraryAt: new Date() }).where(eq(goal.id, g.id));
      await attachToLessons(g.id, twin[0].library);
      return full(twin[0].library);
    }
  }

  let items: LibraryItem[] = [];
  for (let attempt = 0; attempt < 2 && !items.length; attempt++) {
    try {
      items = await ask(g, ms, lang);
    } catch (err) {
      console.warn(`[library] ${g.id}: ${err instanceof Error ? err.message : err}`);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  const checked = (await Promise.all(items.map(verify))).filter((x): x is LibraryItem => x !== null);
  const unique = checked.filter((x, i) => checked.findIndex((y) => y.url === x.url) === i).slice(0, 12);
  await db().update(goal).set({ library: unique, libraryAt: new Date() }).where(eq(goal.id, g.id));
  if (unique.length) await attachToLessons(g.id, unique);
  console.log(`[library] ${g.id}: ${unique.length} of ${items.length} links kept`);
  return full(unique);
}

async function ask(g: typeof goal.$inferSelect, ms: { week: number; title: string }[], lang: "en" | "ru"): Promise<LibraryItem[]> {
  const weeks = ms.map((m) => `Week ${m.week}: ${m.title}`).join("\n");
  const have = essentialsFor(g.hobby);
  const instructions = `You are a professional ${g.hobby} coach building a free study library for one student.
Use web search. Return only real pages you found, with exact URLs (YouTube watch URLs for videos, never search pages).
Prefer the most respected free sources (well-known teachers, official courses, universities, non-profits), and always include the most popular free interactive platform for this hobby when one exists (for example Lichess for chess, Duolingo for languages, JustinGuitar for guitar).
${have.length ? `The library already starts with: ${have.map((e) => `${e.title} (${e.url})`).join("; ")}. Do not repeat those; add specific lessons and videos that go deeper.` : ""}
${lang === "ru" ? "The student speaks Russian: write \"why\" in Russian, polite «вы»; include Russian-language videos when good ones exist." : "Write \"why\" in English."}
Output JSON lines only, one object per line, no prose:
{"title":"<exact page or video title>","url":"<https url>","kind":"video|course|channel|article|app|book","source":"<creator or site>","why":"<max 14 words: what it gives this student>","free":true,"week":<plan week it fits best, 0 = whole way>}`;
  const input = `Student goal: ${g.target}
Hobby: ${g.hobby}. Level: ${g.level}. ${g.weeks} weeks.
Plan:
${weeks}

Give 10 items: 5 YouTube videos matched to specific weeks above, 2 or 3 free courses or structured programmes, 1 or 2 channels or sites to follow, optionally 1 free app.`;
  let text = "";
  for await (const e of streamResponse({ instructions, input, tools: [{ type: "web_search" }], effort: "low", maxOutputTokens: 4000 })) {
    if (e.type === "delta") text += e.text;
  }
  const out: LibraryItem[] = [];
  for (const line of text.split("\n")) {
    const l = line.trim().replace(/^```(json)?|```$/g, "").replace(/,$/, "");
    if (!l.startsWith("{")) continue;
    try {
      const o = JSON.parse(l) as Record<string, unknown>;
      const url = String(o.url ?? "").trim();
      if (!/^https:\/\//.test(url) || /\/results\?|google\.[a-z.]+\/search/.test(url)) continue;
      const kind = String(o.kind ?? "").toLowerCase() as LibraryItem["kind"];
      out.push({
        title: String(o.title ?? "").slice(0, 140) || url,
        url,
        kind: KINDS.has(kind) ? kind : /youtu/.test(url) ? "video" : "article",
        source: String(o.source ?? "").slice(0, 60),
        why: String(o.why ?? "").slice(0, 160),
        free: o.free !== false,
        week: Math.max(0, Math.min(g.weeks, Math.round(Number(o.week) || 0))),
      });
    } catch {
      /* not a JSON line */
    }
  }
  return out;
}

/** Keeps a link only if it really opens: YouTube through oEmbed (also gives the true title), others by a request. */
async function verify(item: LibraryItem): Promise<LibraryItem | null> {
  const signal = AbortSignal.timeout(7000);
  try {
    const vid = youtubeId(item.url);
    if (vid) {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(item.url)}`, { signal });
      if (!r.ok) return drop(item, `oEmbed ${r.status}`);
      const o = (await r.json()) as { title?: string; author_name?: string };
      return { ...item, url: `https://www.youtube.com/watch?v=${vid}`, kind: "video", title: o.title || item.title, source: o.author_name || item.source };
    }
    if (/youtube\.com\/(@|channel\/|c\/|user\/|playlist)/.test(item.url)) item = { ...item, kind: item.url.includes("playlist") ? "course" : "channel" };
    const r = await fetch(item.url, { method: "GET", redirect: "follow", signal, headers: { "user-agent": "Mozilla/5.0 (compatible; HobbyLifestyleLinkCheck/1.0)", accept: "text/html,*/*" } });
    void r.body?.cancel();
    // Some sites refuse automated requests (403/429) though the page is real; 404s and dead hosts are dropped.
    return r.ok || r.status === 403 || r.status === 429 || r.status === 405 ? item : drop(item, `HTTP ${r.status}`);
  } catch (err) {
    return drop(item, err instanceof Error ? err.message : "failed");
  }
}

function drop(item: LibraryItem, why: string): null {
  console.warn(`[library] dropped ${item.url} (${why})`);
  return null;
}

/** Gives each planned lesson the videos picked for its week (before the search links it already had). */
async function attachToLessons(goalId: string, items: LibraryItem[]) {
  const videos = items.filter((x) => x.kind === "video" && x.week > 0);
  if (!videos.length) return;
  const lessons = await db()
    .select({ id: practice.id, week: practice.week, resources: practice.resources })
    .from(practice)
    .where(and(eq(practice.goalId, goalId), eq(practice.status, "planned")));
  for (const l of lessons) {
    const mine = videos.filter((v) => v.week === l.week);
    if (!mine.length) continue;
    const add: Resource[] = mine.filter((v) => !l.resources.some((r) => r.url === v.url)).map((v) => ({ title: v.title, url: v.url, kind: "Video", source: v.source }));
    if (!add.length) continue;
    await db().update(practice).set({ resources: [...add, ...l.resources].slice(0, 4) }).where(eq(practice.id, l.id));
  }
}

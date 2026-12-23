import "server-only";
import { z } from "zod";
import type { FreeSlot, LessonStep, Resource } from "@hobby/db";
import { addDays, daysBetween, isoDate, minutesToTime, parseIso, stripEmoji, timeToMinutes, weekStart } from "@/lib/utils";
import catalogJson from "./catalog.json";
import { RU_LESSONS, RU_OWN, type Lessons } from "./russian";
import { AIError, aiSettings, streamResponse } from "../ai/openai";
import { builtinName, essentialsFor, essentialsPrompt, knownUrl } from "../coach/essentials";
import { HABIT_ICONS, iconKey } from "@/lib/icons";
import { translate } from "@/lib/i18n";

/* ------------------------------------------------------------------ Types */

export type GoalInput = {
  hobby: string;
  target: string;
  level: string;
  deadline: string; // ISO date
  minutes: number; // per session
  perWeek: number; // sessions per week
  freeSlots: FreeSlot[];
  startDate?: string;
};

const stepSchema = z.object({
  title: z.string().min(1).max(120),
  minutes: z.number().int().min(1).max(180),
  tip: z.string().max(240).optional(),
});
const resourceSchema = z.object({
  title: z.string().min(1).max(140),
  url: z.string().max(400).default(""),
  kind: z.string().max(30).default("Video"),
  source: z.string().max(60).default(""),
});
export const sessionDraftSchema = z.object({
  title: z.string().min(1).max(90),
  detail: z.string().max(400).default(""),
  steps: z.array(stepSchema).max(8).default([]),
  resources: z.array(resourceSchema).max(4).default([]),
});
export const weekDraftSchema = z.object({
  week: z.number().int().min(1),
  milestone: z.object({ title: z.string().min(1).max(100), detail: z.string().max(300).default("") }),
  sessions: z.array(sessionDraftSchema).min(1).max(7),
});
export type WeekDraft = z.infer<typeof weekDraftSchema>;
export type SessionDraft = z.infer<typeof sessionDraftSchema>;

export type PlanDraft = {
  summary: string;
  weeks: WeekDraft[];
  skills: string[];
  habits: { title: string; emoji: string; perWeek: number }[];
};

export type ScheduledSession = SessionDraft & { week: number; date: string; start: string; minutes: number };

/* ------------------------------------------------------------------ Built-in knowledge */

type CatalogEntry = Lessons & { resources: { title: string; kind: string; source: string; url: string }[] };
const catalog = catalogJson as unknown as {
  catalog: Record<string, CatalogEntry>;
  ownStages: [string, string][];
  ownTasks: [string, string][];
};

function searchUrl(kind: string, q: string): string {
  const enc = encodeURIComponent(q);
  if (kind === "Video") return `https://www.youtube.com/results?search_query=${enc}`;
  return `https://www.google.com/search?q=${enc}`;
}

/**
 * A lesson resource with a link that opens: a checked page for a known source (the AI wrote "Lichess", so
 * it goes to Lichess), otherwise a search for exactly what was named. Links the AI made up are never kept.
 */
export function resolveResource(hobby: string, r: Resource): Resource {
  const known = knownUrl(hobby, r);
  return { ...r, url: known ?? searchUrl(r.kind, `${r.source} ${r.title}`.trim()) };
}

export function weeksBetween(start: string, deadline: string): number {
  return Math.max(1, Math.min(26, Math.ceil((daysBetween(start, deadline) + 1) / 7)));
}

/** "Easy run" inside a sentence is "easy run"; at its start, and for names like "F chord" or "C major", it stays as it is. */
function midSentence(title: string, sentence: string): string {
  if (sentence.startsWith("{milestone}") || (/^\p{Lu}[\s\p{Lu}]/u.test(title) && !title.startsWith("A "))) return title;
  return title.charAt(0).toLowerCase() + title.slice(1);
}

/**
 * The language a plan is written in: the app's own, also when the goal is an English song title in the Russian app.
 * A goal written in Russian gets a Russian plan in the English app too.
 */
export function planLang(target: string, app: "en" | "ru"): "en" | "ru" {
  return app === "ru" || /[а-яё]/i.test(target) ? "ru" : "en";
}

/** A complete plan from the built-in knowledge, in the person's language: instant, and works without the AI. */
export function builtinDraft(input: GoalInput, weeks: number, app: "en" | "ru" = "en"): PlanDraft {
  const lang = planLang(input.target, app);
  const name = builtinName(input.hobby);
  const entry = catalog.catalog[name] ?? null;
  const say = (en: string, ru: string) => (lang === "ru" ? ru : en);
  const { stages, tasks, warm: warmUp, check: checkUp }: Lessons = lang === "ru" ? (RU_LESSONS[name] ?? RU_OWN) : (entry ?? { stages: catalog.ownStages, tasks: catalog.ownTasks });
  const resources: Resource[] = (entry?.resources ?? []).map((r) => ({
    ...r,
    url: r.url || searchUrl(r.kind, `${r.source} ${r.title}`),
  }));
  // Built-in hobbies without their own lesson catalog still get their checked go-to resources.
  if (!resources.length)
    for (const e of essentialsFor(input.hobby))
      resources.push({ title: e.title, url: e.url, source: e.source, kind: e.kind === "channel" || e.kind === "video" ? "Video" : e.kind === "course" ? "Course" : e.kind === "app" ? "App" : "Article" });
  if (!resources.length) {
    resources.push(
      { title: `${input.hobby} for beginners`, kind: "Video", source: "YouTube", url: searchUrl("Video", `${input.hobby} beginner tutorial`) },
      { title: `${input.hobby} community tips`, kind: "Article", source: "Reddit", url: `https://www.reddit.com/search/?q=${encodeURIComponent(input.hobby + " beginner tips")}` },
    );
  }
  const out: WeekDraft[] = [];
  for (let w = 1; w <= weeks; w++) {
    const [title, detail] = stages[Math.min(stages.length - 1, Math.floor(((w - 1) * stages.length) / weeks))] ?? [
      "Practice",
      "",
    ];
    const sessions: SessionDraft[] = [];
    for (let i = 0; i < input.perWeek; i++) {
      const [tTitle, tDetail] = tasks[(w - 1 + i) % tasks.length] ?? ["Practice", "{milestone}"];
      const body = tDetail.replace("{milestone}", midSentence(title, tDetail)).replace("{tempo}", String(60 + w * 4));
      // Every lesson has the same arc: warm up, practise, check yourself, reflect.
      const warm = Math.max(2, Math.round(input.minutes * 0.15));
      const check = Math.max(2, Math.round(input.minutes * 0.15));
      const reflect = Math.max(1, Math.round(input.minutes * 0.07));
      const main = Math.max(5, input.minutes - warm - check - reflect);
      sessions.push({
        title: tTitle,
        detail: body,
        steps: [
          { title: warmUp?.[0] ?? say("Warm up", "Разминка"), minutes: warm, tip: warmUp?.[1] ?? say("Start slow and loose; this is where good form begins.", "Начните медленно и свободно: здесь рождается хорошая техника.") },
          { title: body.length > 70 ? tTitle : body, minutes: main, tip: detail },
          { title: checkUp?.[0] ?? say("Check: one run-through without stopping", "Проверка: один раз без остановки"), minutes: check, tip: checkUp?.[1] ?? say("Can you do it once, cleanly, at an easy pace? That is today's proof.", "Получается один раз чисто и в спокойном темпе? Значит, сегодня всё удалось.") },
          { title: say("Note what felt hard", "Запишите, что было трудно"), minutes: reflect, tip: say("One sentence is enough; it shapes the next session.", "Хватит одного предложения: по нему строится следующее занятие.") },
        ],
        resources: resources.slice((w + i) % Math.max(1, resources.length), ((w + i) % Math.max(1, resources.length)) + 1),
      });
    }
    out.push({ week: w, milestone: { title, detail }, sessions });
  }
  return {
    summary: lang === "ru"
      ? `План на ${weeks} нед. к цели «${input.target}»: занятий в неделю ${input.perWeek}, по ${input.minutes} минут. Сначала «${stages[0]![0]}», в конце «${stages[stages.length - 1]![0]}».`
      : `${weeks} weeks to "${input.target}": ${input.perWeek} sessions a week, ${input.minutes} minutes each, building from ${stages[0]?.[0]?.toLowerCase() ?? "the basics"} to ${stages[stages.length - 1]?.[0]?.toLowerCase() ?? "your goal"}.`,
    weeks: out,
    skills: stages.slice(0, 8).map(([t]) => t),
    habits: [{ title: lang === "ru" ? `5 минут: ${translate(input.hobby, "ru").toLowerCase()}` : `5 minutes of ${input.hobby.toLowerCase()}`, emoji: iconKey(null, input.hobby), perWeek: 5 }],
  };
}

/* ------------------------------------------------------------------ Scheduling */

const DEFAULT_SLOTS: FreeSlot[] = [
  { day: 0, start: "18:30", end: "20:30" },
  { day: 2, start: "18:30", end: "20:30" },
  { day: 4, start: "18:30", end: "20:30" },
  { day: 5, start: "10:00", end: "12:00" },
  { day: 6, start: "10:00", end: "12:00" },
  { day: 1, start: "18:30", end: "20:30" },
  { day: 3, start: "18:30", end: "20:30" },
];

/** Picks `perWeek` slots spread over the week (longest first, then the most evenly spaced days). */
function pickSlots(free: FreeSlot[], perWeek: number, minutes: number): FreeSlot[] {
  const fitting = (free.length ? free : DEFAULT_SLOTS).filter(
    (s) => timeToMinutes(s.end) - timeToMinutes(s.start) >= Math.min(minutes, 30),
  );
  const pool = fitting.length ? fitting : DEFAULT_SLOTS;
  const byDay = new Map<number, FreeSlot>();
  for (const s of pool) if (!byDay.has(s.day)) byDay.set(s.day, s);
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const want = Math.min(perWeek, 7);
  const chosen: FreeSlot[] = [];
  if (days.length <= want) {
    chosen.push(...days.map((d) => byDay.get(d)!));
    // Fewer free days than sessions: reuse days (second slot of the day if any).
    for (const s of pool) if (chosen.length < want && !chosen.includes(s)) chosen.push(s);
  } else {
    for (let i = 0; i < want; i++) chosen.push(byDay.get(days[Math.floor((i * days.length) / want)]!)!);
  }
  return chosen.sort((a, b) => a.day - b.day || timeToMinutes(a.start) - timeToMinutes(b.start));
}

/** A time already taken: another goal's session, or an event in the person's Google Calendar. */
export type Busy = { date: string; start: string; minutes: number };

function overlaps(a: Busy, b: Busy): boolean {
  if (a.date !== b.date) return false;
  const as = timeToMinutes(a.start);
  const bs = timeToMinutes(b.start);
  return as < bs + b.minutes && bs < as + a.minutes;
}

/** Every date a weekly slot falls on between two dates (inclusive), earliest first. */
function occurrences(slots: FreeSlot[], from: string, to: string): { date: string; start: string; end: string }[] {
  const out: { date: string; start: string; end: string }[] = [];
  for (let monday = weekStart(from); monday <= to; monday = addDays(monday, 7))
    for (const s of slots) {
      const date = addDays(monday, s.day);
      if (date >= from && date <= to) out.push({ date, start: s.start, end: s.end });
    }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/** `n` of the list, evenly, always with the first and the last: a plan with too little time still reaches its goal. */
function thin<T>(list: T[], n: number): T[] {
  if (n >= list.length) return list;
  if (n < 2) return list.slice(0, n);
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]!);
}
/** `n` items spread evenly over a list. */
function spread<T>(list: T[], n: number): T[] {
  if (n >= list.length) return list;
  return Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]!);
}

/**
 * Gives every drafted session a real date and time: the lessons go in order onto the person's usual practice
 * times from today on, skipping any time another session already uses. When those times run out before the
 * deadline (a plan started mid-week, or other goals use them), it takes their other free times, then their usual
 * time on days that have nothing yet. Never two sessions at once, never in the past, never after the deadline.
 */
export function schedule(draft: PlanDraft, input: GoalInput, start: string, busy: Busy[] = [], today = isoDate()): ScheduledSession[] {
  const from = start > today ? start : today;
  const minutes = input.minutes;
  const lessons = draft.weeks.flatMap((w) => w.sessions.map((s) => ({ ...s, week: w.week })));
  const slots = pickSlots(input.freeSlots, input.perWeek, minutes);
  const isFree = (o: { date: string; start: string }) => !busy.some((b) => overlaps({ ...o, minutes }, b));
  // The first free start inside the free window (a meeting until 19:00 moves an 18:00 lesson to 19:00).
  const place = (o: { date: string; start: string; end: string }): { date: string; start: string } | null => {
    const lo = timeToMinutes(o.start);
    const hi = Math.min(24 * 60 - minutes, Math.max(lo, timeToMinutes(o.end) - minutes));
    for (let m = lo; m <= hi; m += 15) {
      const c = { date: o.date, start: minutesToTime(m) };
      if (isFree(c)) return c;
    }
    return null;
  };
  const spots = occurrences(slots, from, input.deadline)
    .map(place)
    .filter((o): o is { date: string; start: string } => o !== null);
  const fill = (candidates: { date: string; start: string; end: string }[]) => {
    const used = new Set(spots.map((o) => o.date));
    const open: { date: string; start: string }[] = [];
    for (const o of candidates) {
      if (used.has(o.date)) continue;
      const c = place(o);
      if (c) {
        used.add(o.date);
        open.push(c);
      }
    }
    spots.push(...spread(open, lessons.length - spots.length));
  };
  if (spots.length < lessons.length) {
    const other = (input.freeSlots.length ? input.freeSlots : DEFAULT_SLOTS).filter(
      (s) => !slots.includes(s) && timeToMinutes(s.end) - timeToMinutes(s.start) >= Math.min(minutes, 30),
    );
    fill(occurrences(other, from, input.deadline));
  }
  // "Sessions only go there": other days only when more was asked for than the marked times hold (the form says so),
  // when no times were marked, or when none of them is left before the date.
  const enough = input.freeSlots.length >= input.perWeek && spots.length > 0;
  if (spots.length < lessons.length && !enough) {
    const usual = slots[0]?.start ?? "18:30";
    fill(occurrences([0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: usual, end: usual })), from, input.deadline));
  }
  spots.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return thin(lessons, spots.length).map((s, i) => ({ ...s, date: spots[i]!.date, start: spots[i]!.start, minutes }));
}

/* ------------------------------------------------------------------ AI curriculum (streamed) */

const PLANNER_INSTRUCTIONS = `You are the planner of Hobby Lifestyle, an AI hobby coach.
Design a progressive, realistic curriculum that takes this learner from their level to their goal by the deadline.
Write every text in the language the request names. Be concrete: real exercises, drills, songs, techniques, numbers (tempo, reps, distances, minutes).

Output format: JSON Lines. One compact JSON object per line, no markdown, no code fences, nothing else.
Line 1: {"type":"summary","text":"<2 sentences: the approach and what they will be able to do>"}
Then the whole outline first, exactly one line per week, in order:
{"type":"milestone","week":<n>,"title":"<what they can do by the end of the week, max 8 words>","detail":"<how to know it is done>"}
Then the lessons, exactly one line per week, in order:
{"type":"week","week":<n>,"sessions":[{"title":"<max 6 words>","detail":"<one sentence focus>","steps":[{"title":"<step>","minutes":<int>,"tip":"<coaching cue>"}],"resources":[{"title":"<specific tutorial or video name>","url":"","kind":"Video|Article|Drill|App|Book","source":"<creator or site>"}]}]}
Then one final line: {"type":"extras","skills":["<6-10 concrete skills from first to last>"],"habits":[{"title":"<tiny daily habit>","emoji":"<icon key: ${HABIT_ICONS.join("|")}>","perWeek":<3-7>}]}

Rules: never use emoji anywhere; each week has exactly the requested number of sessions; step minutes add up to the session length; exactly 4 steps per session in this order: a warm-up, the main practice, a check (a short self-test such as one run-through without stopping), and a reflect step (note in one sentence what felt hard);
keep it tight: details under 15 words, tips under 12 words, one resource per session;
difficulty grows week by week; include rest/review naturally.
Resources: name the free resources a respected coach would really hand a student, the most popular and best free ones first
(e.g. Lichess Learn and Lichess puzzles for chess, JustinGuitar for guitar, NHS Couch to 5K for running, Drawabox for drawing, Duolingo and Anki for languages).
When the prompt lists "Trusted resources", use them wherever a lesson fits one, with their exact url; for any other resource leave url empty (never invent links).
If the goal is informal or has typos, read it generously and plan for what the learner clearly means.`;

export type PlanEvent =
  | { type: "status"; text: string }
  | { type: "summary"; text: string }
  | { type: "milestone"; week: number; title: string; detail: string }
  | { type: "week"; week: WeekDraft }
  | { type: "fallback"; reason: string };

const milestoneSchema = z.object({
  week: z.number().int().min(1),
  title: z.string().min(1).transform((t) => t.slice(0, 120)),
  detail: z.string().catch("").transform((t) => t.slice(0, 300)),
});

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : "");

/**
 * One AI lesson, read leniently: the model's JSON varies a little between runs (name for title, plain-string
 * steps, null tips, 7.5 minutes). Anything usable is kept; only a lesson with no title is dropped.
 */
function looseSession(x: unknown): SessionDraft | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const title = text(o.title ?? o.name, 90);
  if (!title) return null;
  const steps = (Array.isArray(o.steps) ? o.steps : [])
    .map((st): SessionDraft["steps"][number] | null => {
      if (typeof st === "string") return st.trim() ? { title: st.trim().slice(0, 120), minutes: 5 } : null;
      if (!st || typeof st !== "object") return null;
      const so = st as Record<string, unknown>;
      const t = text(so.title ?? so.name ?? so.step, 120);
      if (!t) return null;
      const m = Math.round(Number(so.minutes ?? so.min ?? so.duration));
      const tip = text(so.tip ?? so.cue, 240);
      return { title: t, minutes: Number.isFinite(m) && m >= 1 ? Math.min(m, 180) : 5, ...(tip ? { tip } : {}) };
    })
    .filter((st): st is SessionDraft["steps"][number] => st !== null)
    .slice(0, 8);
  const resources = (Array.isArray(o.resources) ? o.resources : o.resource ? [o.resource] : [])
    .map((r) => {
      if (!r || typeof r !== "object") return null;
      const ro = r as Record<string, unknown>;
      const t = text(ro.title ?? ro.name, 140);
      return t ? { title: t, url: text(ro.url, 400), kind: text(ro.kind, 30) || "Video", source: text(ro.source, 60) } : null;
    })
    .filter((r): r is SessionDraft["resources"][number] => r !== null)
    .slice(0, 4);
  return { title, detail: text(o.detail ?? o.focus ?? o.description, 400), steps, resources };
}

/**
 * Streams the AI curriculum in one call: the summary and the whole outline (one milestone per
 * week) arrive within seconds, then each week's lessons. (The AI account answers one request at a
 * time, so one stream is faster than parallel calls.) Weeks the AI misses or gets wrong are filled
 * from the built-in plan, so the result is always complete.
 */
export async function* aiDraft(input: GoalInput, weeks: number, signal?: AbortSignal, app: "en" | "ru" = "en"): AsyncGenerator<PlanEvent, PlanDraft> {
  const fallback = builtinDraft(input, weeks, app);
  const draft: PlanDraft = { summary: fallback.summary, weeks: [], skills: fallback.skills, habits: fallback.habits };
  const s = await aiSettings();
  if (!s.key) {
    yield { type: "fallback", reason: "AI not configured" };
    for (const w of fallback.weeks) yield { type: "week", week: w };
    return fallback;
  }
  const trusted = essentialsPrompt(input.hobby);
  const prompt = `Hobby: ${input.hobby}
Goal: ${input.target}
Language: ${planLang(input.target, app) === "ru" ? "Russian" : "English, unless the goal is a sentence in another language (a song or book title is not)"}
Current level: ${input.level}
Weeks: ${weeks} (today ${isoDate()}, deadline ${input.deadline})
Sessions per week: ${input.perWeek}
Minutes per session: ${input.minutes}${trusted ? `\nTrusted resources for ${input.hobby} (checked links):\n${trusted}` : ""}`;
  let buffer = "";
  const milestones = new Map<number, { title: string; detail: string }>();
  const done = new Map<number, WeekDraft>();
  const handleLine = function* (line: string): Generator<PlanEvent> {
    // No emoji in plans: the app speaks in line icons. Removing them keeps the JSON valid.
    const trimmed = stripEmoji(line).trim().replace(/^```(json)?/, "").replace(/```$/, "").trim();
    if (!trimmed.startsWith("{")) return;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return;
    }
    if (obj.type === "summary" && typeof obj.text === "string") {
      draft.summary = obj.text.slice(0, 500);
      yield { type: "summary", text: draft.summary };
    } else if (obj.type === "milestone") {
      const m = milestoneSchema.safeParse(obj);
      if (m.success && m.data.week <= weeks && !milestones.has(m.data.week)) {
        milestones.set(m.data.week, { title: m.data.title, detail: m.data.detail });
        yield { type: "milestone", week: m.data.week, title: m.data.title, detail: m.data.detail };
      }
    } else if (obj.type === "week" && typeof obj.week === "number") {
      const n = obj.week;
      const base = fallback.weeks[n - 1];
      if (!base || done.has(n)) return;
      const milestone = milestones.get(n) ?? (obj.milestone as { title: string; detail: string } | undefined) ?? base.milestone;
      const raw = (Array.isArray(obj.sessions) ? obj.sessions : Array.isArray(obj.lessons) ? obj.lessons : Array.isArray(obj.items) ? obj.items : []) as unknown[];
      const sessions = raw.map(looseSession).filter((x): x is SessionDraft => x !== null);
      const parsed = weekDraftSchema.safeParse({
        week: n,
        milestone: { title: milestone.title.slice(0, 100), detail: (milestone.detail || base.milestone.detail).slice(0, 300) },
        sessions,
      });
      if (!parsed.success) {
        console.warn(`[planner] week ${n} rejected:`, parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
        return;
      }
      const w = parsed.data;
      w.sessions = w.sessions.slice(0, input.perWeek);
      while (w.sessions.length < input.perWeek) w.sessions.push(base.sessions[w.sessions.length % base.sessions.length]!);
      w.sessions = w.sessions.map((sess) => ({ ...sess, resources: sess.resources.map((r) => resolveResource(input.hobby, r)) }));
      done.set(n, w);
      yield { type: "week", week: w };
    } else if (obj.type === "extras") {
      const skills = z.array(z.string().max(80)).max(12).safeParse(obj.skills);
      if (skills.success && skills.data.length) draft.skills = skills.data;
      const habits = z
        .array(z.object({ title: z.string().max(80), emoji: z.string().max(20).default("check"), perWeek: z.number().int().min(1).max(7) }))
        .max(3)
        .safeParse(obj.habits);
      if (habits.success && habits.data.length) draft.habits = habits.data;
    }
  };
  try {
    yield { type: "status", text: "Designing your curriculum" };
    for await (const e of streamResponse({ instructions: PLANNER_INSTRUCTIONS, input: prompt, effort: s.plannerEffort, signal })) {
      if (e.type !== "delta") continue;
      buffer += e.text;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        yield* handleLine(line);
      }
    }
    if (buffer.trim()) yield* handleLine(buffer);
  } catch (err) {
    yield { type: "fallback", reason: err instanceof AIError ? err.message : "The AI stopped early" };
  }
  // Weeks the AI did not write: the built-in lessons, under the AI's milestone when there is one.
  for (const base of fallback.weeks) {
    if (done.has(base.week)) continue;
    const m = milestones.get(base.week);
    const w = m ? { ...base, milestone: { title: m.title, detail: m.detail || base.milestone.detail } } : base;
    done.set(base.week, w);
    yield { type: "week", week: w };
  }
  draft.weeks = [...done.values()].sort((a, b) => a.week - b.week);
  return draft;
}

export function steps(s: SessionDraft): LessonStep[] {
  return s.steps.map((x) => ({ title: x.title, minutes: x.minutes, ...(x.tip ? { tip: x.tip } : {}) }));
}

export function defaultDeadline(weeks = 8): string {
  const d = parseIso(isoDate());
  d.setDate(d.getDate() + weeks * 7 - 1);
  return isoDate(d);
}

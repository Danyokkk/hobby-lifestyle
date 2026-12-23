import { HOBBIES } from "@hobby/config";
import type { LibraryItem, Resource } from "@hobby/db";
import { translate } from "@/lib/i18n";
import catalogJson from "../planner/catalog.json";

/**
 * The go-to free resources a real coach names first for each built-in hobby (Lichess for chess,
 * JustinGuitar for guitar, Couch to 5K for running…). Every link was opened by hand. They lead the
 * goal's library, the AI planner may use their exact links in lessons, and lessons that name one of
 * these sources get the real page instead of a search link.
 */
export type Essential = { title: string; url: string; kind: LibraryItem["kind"]; source: string; why: string; whyRu: string };

const ESSENTIALS = (catalogJson as unknown as { essentials: Record<string, Essential[]> }).essentials;

/** The built-in hobby somebody means, also when they typed its Russian name themselves. */
export function builtinName(hobby: string): string {
  const typed = hobby.trim().toLowerCase();
  return HOBBIES.find((h) => typed === h.name.toLowerCase() || typed === translate(h.name, "ru").toLowerCase())?.name ?? hobby;
}

/** The essentials for a hobby name (built-in names, any case, English or Russian; also "chess club", "learn guitar"). */
export function essentialsFor(hobby: string): Essential[] {
  const exact = ESSENTIALS[builtinName(hobby)];
  if (exact) return exact;
  const words = hobby.toLowerCase();
  const key = Object.keys(ESSENTIALS).find((k) => new RegExp(`\\b${k.toLowerCase()}\\b`).test(words));
  return key ? ESSENTIALS[key]! : [];
}

/** As library cards, in the learner's language, for the whole plan (week 0). */
export function essentialItems(hobby: string, lang: string): LibraryItem[] {
  return essentialsFor(hobby).map((e) => ({
    title: e.title,
    url: e.url,
    kind: e.kind,
    source: e.source,
    why: lang === "ru" ? e.whyRu : e.why,
    free: true,
    week: 0,
  }));
}

/** The library with the essentials first; nothing twice (same link or same site and title). */
export function withEssentials(hobby: string, items: LibraryItem[], lang: string): LibraryItem[] {
  const first = essentialItems(hobby, lang);
  const seen = new Set(first.map((x) => normal(x.url)));
  return [...first, ...items.filter((x) => !seen.has(normal(x.url)))];
}

function normal(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/[/#?]+$/, "").toLowerCase();
}

/** "Lichess Learn (Lichess, course): https://lichess.org/learn" lines for the planner's prompt. */
export function essentialsPrompt(hobby: string): string {
  return essentialsFor(hobby)
    .map((e) => `- ${e.title} (${e.source}, ${e.kind}): ${e.url}`)
    .join("\n");
}

/**
 * The real page for a lesson's resource: the AI's link when it is one of the checked essentials, else
 * the essential whose source the AI named (it wrote "Lichess", we know where Lichess teaches), else none.
 */
export function knownUrl(hobby: string, r: Pick<Resource, "title" | "url" | "source">): string | null {
  const list = essentialsFor(hobby);
  if (!list.length) return null;
  const url = r.url.trim();
  if (url && list.some((e) => normal(e.url) === normal(url))) return url;
  const src = `${r.source} ${r.title}`.toLowerCase();
  const bySource = list.filter((e) => src.includes(e.source.toLowerCase()) || src.includes(e.title.toLowerCase().split(/[:(]/)[0]!.trim()));
  if (!bySource.length) return null;
  // Several pages from one site (Lichess Learn, puzzles, practice): the one whose title shares the most words.
  const words = new Set(src.split(/\W+/).filter((w) => w.length > 3));
  const score = (e: Essential) => e.title.toLowerCase().split(/\W+/).filter((w) => words.has(w)).length;
  return [...bySource].sort((a, b) => score(b) - score(a))[0]!.url;
}

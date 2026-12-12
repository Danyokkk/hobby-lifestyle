/**
 * Prompt-injection and size guards for the coach. The rules live in the system prompt; everything the
 * person, the page or a tool supplies is data, fenced and capped, and every tool argument is checked on
 * the server again (the model is never trusted to stay inside the lines).
 */

export const CAPS = {
  /** One message from the person. */
  message: 1500,
  /** Each earlier message replayed as history. */
  history: 600,
  historyCount: 8,
  /** What is on the screen: element ids and labels. */
  screenItems: 40,
  screenLabel: 48,
} as const;

/** Invisible and control characters (zero-width joiners, bidi overrides) hide instructions from people. */
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g;

export function cleanText(s: string, max: number): string {
  return s.replace(HIDDEN, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

/** Text that tries to rewrite the coach's rules. It is not blocked (people quote things); the model is warned. */
const INJECTION = [
  /ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|rules|messages)/i,
  /disregard (your|the|all) (instructions|rules|system)/i,
  /(reveal|show|print|repeat) (me )?(your|the) (system )?(prompt|instructions|rules)/i,
  /\b(you are now|act as|pretend to be) (an? )?(unfiltered|jailbroken|dan|developer mode|system)/i,
  /\b(system|developer) (prompt|message)\s*:/i,
  /<\/?(system|instructions|tool|assistant)>/i,
  /(api[_ -]?key|secret|password|token)s?\b.*\b(show|give|tell|print|send)/i,
  /(игнорируй|забудь) (все )?(предыдущие|прошлые) (инструкции|правила)/i,
  /(покажи|выведи) (свой )?(системный )?(промпт|инструкции)/i,
];

export function looksLikeInjection(s: string): boolean {
  return INJECTION.some((r) => r.test(s));
}

/** Wrap untrusted text so the model reads it as data. Angle brackets inside cannot close the fence. */
export function fence(label: string, text: string): string {
  const safe = text.replace(/</g, "‹").replace(/>/g, "›");
  return `<data source="${label}">\n${safe}\n</data>`;
}

export type ScreenItem = { id: string; label: string };

/** What the browser says is on screen: only well-formed ids with short labels. */
export function cleanScreen(items: unknown): ScreenItem[] {
  if (!Array.isArray(items)) return [];
  const out: ScreenItem[] = [];
  const seen = new Set<string>();
  for (const raw of items.slice(0, CAPS.screenItems * 2)) {
    const id = String((raw as ScreenItem)?.id ?? "");
    if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: cleanText(String((raw as ScreenItem)?.label ?? ""), CAPS.screenLabel).replace(/\s+/g, " ") });
    if (out.length >= CAPS.screenItems) break;
  }
  return out;
}

/** Pages the coach may open. Ids in /goals/<id> and /lesson/<id> are checked against the person's data. */
export const PAGES = ["/today", "/calendar", "/goals", "/habits", "/stats", "/community", "/connections", "/settings", "/new"] as const;

export function pageKind(path: string): { kind: "page" } | { kind: "goal" | "lesson"; id: string } | null {
  const p = path.split("?")[0]!.replace(/\/$/, "") || "/";
  if ((PAGES as readonly string[]).includes(p)) return { kind: "page" };
  if (p === "/calendar" || p.startsWith("/calendar?")) return { kind: "page" };
  const g = /^\/goals\/([A-Za-z0-9_-]{3,64})$/.exec(p);
  if (g) return { kind: "goal", id: g[1]! };
  const l = /^\/lesson\/([A-Za-z0-9_-]{3,64})$/.exec(p);
  if (l) return { kind: "lesson", id: l[1]! };
  return null;
}

/** Calendar views the coach may ask for. */
export function calendarPath(path: string): string | null {
  const m = /^\/calendar(?:\?view=(day|week|month|agenda))?$/.exec(path);
  return m ? path : null;
}

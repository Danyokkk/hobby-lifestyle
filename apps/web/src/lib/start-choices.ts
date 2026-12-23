"use client";

/**
 * The answers somebody gave on /start before they had an account. They stay in this browser: nothing is sent or
 * stored elsewhere. After signing up, /new builds the plan from them, so nobody answers the same thing twice.
 */
export type StartChoices = {
  hobby: string;
  target: string;
  level: string;
  deadline: string;
  minutes: number;
  perWeek: number;
  /** Free time as grid keys: "0:evening" is Monday evening. */
  free: string[];
};

const KEY = "hobby-start";
/** Long enough to confirm an account; after that, answers from another day would only surprise. */
const KEEP_MS = 24 * 3_600_000;

export function keepChoices(c: StartChoices) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...c, at: Date.now() }));
  } catch {
    // Private mode without storage: they answer again after signing up.
  }
}

export function forgetChoices() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** The raw text, so it can be a stable value for useSyncExternalStore. */
export function rawChoices(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function parseChoices(raw: string, now = Date.now()): StartChoices | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as StartChoices & { at?: number };
    const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
    if (!c.at || now - c.at > KEEP_MS) return null;
    if (!text(c.hobby, 40) || !text(c.target, 200) || !text(c.level, 40) || !/^\d{4}-\d{2}-\d{2}$/.test(c.deadline)) return null;
    if (!(c.minutes >= 10 && c.minutes <= 180) || !(c.perWeek >= 1 && c.perWeek <= 7) || !Array.isArray(c.free)) return null;
    return { hobby: c.hobby, target: c.target, level: c.level, deadline: c.deadline, minutes: c.minutes, perWeek: c.perWeek, free: c.free.filter((k) => /^[0-6]:(morning|midday|evening)$/.test(String(k))) };
  } catch {
    return null;
  }
}

import { addDays, parseIso, timeToMinutes, minutesToTime } from "./utils";

/** A weekly free-time window: 0 = Monday … 6 = Sunday, times "HH:MM". */
export type FreeWindow = { day: number; start: string; end: string };
/** A time already taken on a given day. */
export type Taken = { date: string; start: string; minutes: number };

const weekday = (date: string) => (parseIso(date).getDay() + 6) % 7;

export function overlapsAny(date: string, start: string, minutes: number, taken: Taken[]): Taken | null {
  const a = timeToMinutes(start);
  for (const t of taken) {
    if (t.date !== date) continue;
    const b = timeToMinutes(t.start);
    if (a < b + t.minutes && b < a + minutes) return t;
  }
  return null;
}

/** Whether a session sits inside one of the person's free-time windows. */
export function insideFreeTime(date: string, start: string, minutes: number, free: FreeWindow[]): boolean {
  const day = weekday(date);
  const a = timeToMinutes(start);
  return free.some((w) => w.day === day && a >= timeToMinutes(w.start) && a + minutes <= timeToMinutes(w.end));
}

/**
 * The next time a session of `minutes` fits: inside the person's free-time windows from `from` on (today only
 * after `nowMinutes` plus a little notice), never on top of anything taken, and not on a day in `avoid` (for
 * example a day that already has a session of the same hobby). With no free time set, the session keeps its own
 * start time on the following days. Null when nothing fits within `days`.
 */
export function nextFreeSlot(opts: {
  from: string;
  nowMinutes: number;
  minutes: number;
  free: FreeWindow[];
  taken: Taken[];
  preferStart: string;
  avoid?: Set<string>;
  days?: number;
  notice?: number;
}): { date: string; start: string } | null {
  const { from, nowMinutes, minutes, free, taken, preferStart, avoid = new Set(), days = 14, notice = 30 } = opts;
  const earliest = (date: string) => (date === from ? nowMinutes + notice : 0);
  const fits = (date: string, startMin: number) =>
    startMin >= earliest(date) && startMin + minutes <= 23 * 60 + 59 && !overlapsAny(date, minutesToTime(startMin), minutes, taken);
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (avoid.has(date)) continue;
    const windows = free.filter((w) => w.day === weekday(date)).sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
    if (free.length) {
      for (const w of windows) {
        for (let m = timeToMinutes(w.start); m + minutes <= timeToMinutes(w.end); m += 15) if (fits(date, m)) return { date, start: minutesToTime(m) };
      }
    } else if (fits(date, timeToMinutes(preferStart))) return { date, start: preferStart };
  }
  // Free time is full: the session's own time on the first day it fits.
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (!avoid.has(date) && fits(date, timeToMinutes(preferStart))) return { date, start: preferStart };
  }
  return null;
}

/**
 * A day someone named without a time ("guitar on Friday"): their free time that day, else `preferStart` or the
 * nearest gap around it. The day is theirs, so it only changes when nothing fits in it any more.
 */
export function slotOnDay(opts: { date: string; today: string; nowMinutes: number; minutes: number; free: FreeWindow[]; taken: Taken[]; preferStart: string }): { date: string; start: string } | null {
  const { date, today, minutes, free, taken, preferStart } = opts;
  const nowMinutes = date === today ? opts.nowMinutes : -30;
  const planned = nextFreeSlot({ from: date, nowMinutes, minutes, free, taken, preferStart, days: 1 });
  if (planned) return planned;
  const fits = (m: number) => m >= nowMinutes + 30 && m + minutes <= 23 * 60 + 59 && !overlapsAny(date, minutesToTime(m), minutes, taken);
  const wish = timeToMinutes(preferStart);
  for (let m = wish; m < 24 * 60; m += 15) if (fits(m)) return { date, start: minutesToTime(m) };
  for (let m = wish - 15; m >= 8 * 60; m -= 15) if (fits(m)) return { date, start: minutesToTime(m) };
  return nextFreeSlot({ from: addDays(date, 1), nowMinutes: -30, minutes, free, taken, preferStart });
}

/**
 * A time someone asked for that is taken: the nearest free start after it that day (in 15-minute steps),
 * otherwise the next free time from that day on. Never earlier than now.
 */
export function slotNear(opts: { date: string; start: string; today: string; nowMinutes: number; minutes: number; free: FreeWindow[]; taken: Taken[] }): { date: string; start: string } | null {
  const { date, start, today, nowMinutes, minutes, free, taken } = opts;
  const now = date === today ? nowMinutes : -1;
  for (let m = timeToMinutes(start); m + minutes <= 23 * 60 + 59; m += 15) {
    const at = minutesToTime(m);
    if (m > now && !overlapsAny(date, at, minutes, taken)) return { date, start: at };
  }
  return nextFreeSlot({ from: date, nowMinutes: date === today ? nowMinutes : 0, minutes, free, taken, preferStart: start });
}

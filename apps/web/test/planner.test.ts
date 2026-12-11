import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { builtinDraft, schedule, weeksBetween, type GoalInput } from "@/server/planner";
import { addDays, timeToMinutes } from "@/lib/utils";

const TODAY = "2026-12-10"; // a Thursday
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T09:00:00`));
});
afterAll(() => vi.useRealTimers());

const input = (over: Partial<GoalInput> = {}): GoalInput => ({
  hobby: "Guitar",
  target: "Play 5 songs around a campfire",
  level: "Beginner",
  deadline: addDays(TODAY, 8 * 7),
  minutes: 30,
  perWeek: 3,
  freeSlots: [
    { day: 0, start: "18:30", end: "20:00" },
    { day: 2, start: "18:30", end: "20:00" },
    { day: 4, start: "19:00", end: "20:00" },
    { day: 5, start: "10:00", end: "12:00" },
  ],
  ...over,
});

describe("weeksBetween", () => {
  it("rounds up to whole weeks and stays between 1 and 26", () => {
    expect(weeksBetween(TODAY, TODAY)).toBe(1);
    expect(weeksBetween(TODAY, addDays(TODAY, 13))).toBe(2);
    expect(weeksBetween(TODAY, addDays(TODAY, 1000))).toBe(26);
  });
});

describe("built-in plan", () => {
  it("has every week with the asked number of sessions, and steps that fill the time", () => {
    const d = builtinDraft(input(), 8);
    expect(d.weeks).toHaveLength(8);
    for (const w of d.weeks) {
      expect(w.sessions).toHaveLength(3);
      expect(w.milestone.title.length).toBeGreaterThan(2);
    }
    expect(d.skills.length).toBeGreaterThan(2);
  });
  it("works for a hobby it has never heard of", () => {
    const d = builtinDraft(input({ hobby: "Pottery", target: "Throw a bowl" }), 4);
    expect(d.weeks).toHaveLength(4);
    expect(d.weeks.flatMap((w) => w.sessions).every((s) => s.title.length > 0)).toBe(true);
  });
});

describe("schedule", () => {
  const goal = input();
  const sessions = schedule(builtinDraft(goal, 8), goal, TODAY);

  it("never schedules in the past or after the deadline", () => {
    expect(sessions.length).toBeGreaterThan(0);
    for (const s of sessions) {
      expect(s.date >= TODAY).toBe(true);
      expect(s.date <= goal.deadline).toBe(true);
    }
  });
  it("only uses the person's free time", () => {
    for (const s of sessions) {
      const day = (new Date(`${s.date}T12:00:00`).getDay() + 6) % 7; // Monday = 0
      const slot = goal.freeSlots.find((f) => f.day === day && f.start === s.start);
      expect(slot, `${s.date} ${s.start}`).toBeTruthy();
      expect(timeToMinutes(s.start) + s.minutes).toBeLessThanOrEqual(timeToMinutes(slot!.end) + 30);
    }
  });
  it("is sorted by date and time and uses the session length", () => {
    const keys = sessions.map((s) => s.date + s.start);
    expect([...keys].sort()).toEqual(keys);
    expect(sessions.every((s) => s.minutes === 30)).toBe(true);
  });
  it("never puts two sessions at the same time, even when the plan starts mid-week", () => {
    // Started on a Thursday: Monday and Wednesday of week 1 have passed.
    const keys = sessions.map((s) => `${s.date} ${s.start}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(sessions.map((s) => s.date)).size).toBe(sessions.length);
  });
  it("keeps every lesson when the free time allows it, in curriculum order", () => {
    expect(sessions).toHaveLength(24);
    const weeks = sessions.map((s) => s.week);
    expect([...weeks].sort((a, b) => a - b)).toEqual(weeks);
  });
  it("keeps every lesson even when only the usual three evenings are free", () => {
    const g = input({ freeSlots: input().freeSlots.slice(0, 3), deadline: addDays(TODAY, 6 * 7) });
    const out = schedule(builtinDraft(g, weeksBetween(TODAY, g.deadline)), g, TODAY);
    expect(out).toHaveLength(weeksBetween(TODAY, g.deadline) * 3);
    expect(new Set(out.map((s) => s.date)).size).toBe(out.length);
    expect(out.every((s) => s.date >= TODAY && s.date <= g.deadline)).toBe(true);
  });
  it("leaves the times other goals already use", () => {
    const busy = sessions.slice(0, 6).map((s) => ({ date: s.date, start: s.start, minutes: 30 }));
    const g = input();
    const out = schedule(builtinDraft(g, 8), g, TODAY, busy);
    for (const s of out) for (const b of busy) expect(`${s.date} ${s.start}`).not.toBe(`${b.date} ${b.start}`);
    expect(out).toHaveLength(24);
  });
  it("fits around Google Calendar events: slides a lesson past a meeting, skips a busy evening", () => {
    const g = input();
    const busy: { date: string; start: string; minutes: number }[] = [];
    for (let d = TODAY; d <= g.deadline; d = addDays(d, 1)) {
      const day = (new Date(`${d}T12:00:00`).getDay() + 6) % 7;
      if (day === 0) busy.push({ date: d, start: "18:00", minutes: 60 }); // Monday meeting until 19:00
      if (day === 2) busy.push({ date: d, start: "17:00", minutes: 300 }); // Wednesday evening class
    }
    const out = schedule(builtinDraft(g, 8), g, TODAY, busy);
    expect(out).toHaveLength(24);
    const overlap = (s: { date: string; start: string; minutes: number }) =>
      busy.some((b) => b.date === s.date && timeToMinutes(s.start) < timeToMinutes(b.start) + b.minutes && timeToMinutes(b.start) < timeToMinutes(s.start) + s.minutes);
    expect(out.filter(overlap)).toEqual([]);
    const mondays = out.filter((s) => (new Date(`${s.date}T12:00:00`).getDay() + 6) % 7 === 0);
    expect(mondays.length).toBeGreaterThan(0);
    expect(mondays.every((s) => s.start === "19:00")).toBe(true);
    expect(out.some((s) => (new Date(`${s.date}T12:00:00`).getDay() + 6) % 7 === 2 && timeToMinutes(s.start) >= 17 * 60)).toBe(false);
  });
  it("falls back to evening slots when no free time is given", () => {
    const g = input({ freeSlots: [] });
    const out = schedule(builtinDraft(g, 2), g, TODAY);
    expect(out.length).toBeGreaterThan(0);
  });
});

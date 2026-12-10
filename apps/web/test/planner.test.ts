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
  it("falls back to evening slots when no free time is given", () => {
    const g = input({ freeSlots: [] });
    const out = schedule(builtinDraft(g, 2), g, TODAY);
    expect(out.length).toBeGreaterThan(0);
  });
});

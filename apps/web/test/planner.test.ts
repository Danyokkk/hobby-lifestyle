import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { builtinDraft, planLang, schedule, weeksBetween, type GoalInput } from "@/server/planner";
import { HOBBIES } from "@hobby/config";
import { phaseOf } from "@/lib/lesson";
import { pastToday } from "@/server/planner/answers";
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

describe("the language of a plan", () => {
  it("is the app's, also for a goal that is an English title", () => {
    expect(planLang("Wonderwall", "ru")).toBe("ru");
    expect(planLang("Wonderwall", "en")).toBe("en");
  });
  it("follows a goal written in Russian in the English app", () => {
    expect(planLang("Сыграть 5 песен у костра", "en")).toBe("ru");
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
  it("starts every hobby of the first screen with its own first lesson", () => {
    const first = HOBBIES.map((h) => builtinDraft(input({ hobby: h.name }), 8).weeks[0]!.milestone.title);
    expect(new Set(first).size).toBe(HOBBIES.length);
    for (const h of [...HOBBIES, { name: "Fencing" }])
      for (const s of builtinDraft(input({ hobby: h.name }), 8).weeks.flatMap((w) => w.sessions)) {
        expect(s.detail).not.toMatch(/[{}]|undefined/);
        expect(s.steps.map((x, i) => phaseOf(x.title, i, 4)), h.name).toEqual(["warmup", "practice", "check", "reflect"]);
        expect(s.steps.reduce((a, x) => a + x.minutes, 0)).toBe(30);
      }
  });
  it("works for a hobby it has never heard of", () => {
    const d = builtinDraft(input({ hobby: "Fencing", target: "Win a bout" }), 4);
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
  it("stays in the marked times when they run short: fewer lessons, but still the first and the last one", () => {
    const g = input({ freeSlots: input().freeSlots.slice(0, 3), deadline: addDays(TODAY, 6 * 7) });
    const draft = builtinDraft(g, weeksBetween(TODAY, g.deadline)); // 7 weeks of lessons for 6 weeks and a day
    const out = schedule(draft, g, TODAY);
    expect(out).toHaveLength(18);
    expect(out.every((s) => [0, 2, 4].includes((new Date(`${s.date}T12:00:00`).getDay() + 6) % 7))).toBe(true);
    expect(out[0]).toMatchObject({ week: 1, title: draft.weeks[0]!.sessions[0]!.title });
    expect(out.at(-1)).toMatchObject({ week: 7, title: draft.weeks.at(-1)!.sessions.at(-1)!.title });
    const weeks = out.map((s) => s.week);
    expect([...weeks].sort((a, b) => a - b)).toEqual(weeks);
    expect(new Set(weeks).size).toBe(7);
  });
  it("uses other days when more sessions were asked for than times were marked", () => {
    const g = input({ freeSlots: input().freeSlots.slice(0, 3), perWeek: 5 });
    const out = schedule(builtinDraft(g, 8), g, TODAY);
    expect(out).toHaveLength(40);
    expect(new Set(out.map((s) => s.date)).size).toBe(out.length);
  });
  it("still makes a plan when none of the marked times is left before the date", () => {
    const g = input({ freeSlots: [{ day: 2, start: "18:30", end: "20:00" }], perWeek: 1, deadline: addDays(TODAY, 3) });
    expect(schedule(builtinDraft(g, 1), g, TODAY)).toHaveLength(1);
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

  it("never starts today at an hour that has passed", () => {
    const g = input({ freeSlots: [{ day: 3, start: "18:30", end: "20:30" }], perWeek: 1 });
    const at = (minutesNow: number) => schedule(builtinDraft(g, 4), g, TODAY, [pastToday(TODAY, minutesNow)])[0]!;
    expect(at(9 * 60)).toMatchObject({ date: TODAY, start: "18:30" });
    const later = at(18 * 60 + 40);
    expect(later.date > TODAY || later.start >= "18:50").toBe(true);
    expect(at(23 * 60 + 58).date > TODAY).toBe(true);
    expect(pastToday(TODAY, 23 * 60 + 58).minutes).toBe(24 * 60);
  });
});

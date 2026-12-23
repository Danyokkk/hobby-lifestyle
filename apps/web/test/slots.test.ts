import { describe, expect, it } from "vitest";
import { insideFreeTime, nextFreeSlot, overlapsAny, slotNear, slotOnDay } from "@/lib/slots";
import { levelOfWeek, phaseOf, quickSteps } from "@/lib/lesson";
import { localNow } from "@/lib/time";

// 2026-12-12 is a Saturday (day 5); Monday 2026-12-14 is day 0.
const evenings = [0, 2, 4].map((day) => ({ day, start: "18:30", end: "21:00" }));

describe("nextFreeSlot: missed sessions find the next free time", () => {
  it("goes to the next free evening, never today after it has passed", () => {
    const slot = nextFreeSlot({ from: "2026-12-12", nowMinutes: 0 * 60 + 41, minutes: 30, free: evenings, taken: [], preferStart: "19:00" });
    expect(slot).toEqual({ date: "2026-12-14", start: "18:30" });
  });
  it("steps around something already planned in that window", () => {
    const taken = [{ date: "2026-12-14", start: "18:30", minutes: 45 }];
    const slot = nextFreeSlot({ from: "2026-12-14", nowMinutes: 9 * 60, minutes: 30, free: evenings, taken, preferStart: "19:00" });
    expect(slot).toEqual({ date: "2026-12-14", start: "19:15" });
  });
  it("skips days that already have a session of the same hobby", () => {
    const slot = nextFreeSlot({ from: "2026-12-14", nowMinutes: 9 * 60, minutes: 30, free: evenings, taken: [], preferStart: "19:00", avoid: new Set(["2026-12-14"]) });
    expect(slot?.date).toBe("2026-12-16");
  });
  it("keeps its own start time when no free time is set", () => {
    const slot = nextFreeSlot({ from: "2026-12-12", nowMinutes: 20 * 60, minutes: 30, free: [], taken: [], preferStart: "19:00" });
    expect(slot).toEqual({ date: "2026-12-13", start: "19:00" });
  });
  it("today only with a little notice", () => {
    const slot = nextFreeSlot({ from: "2026-12-14", nowMinutes: 18 * 60 + 50, minutes: 30, free: evenings, taken: [], preferStart: "19:00" });
    expect(slot).toEqual({ date: "2026-12-14", start: "19:30" });
  });
});

describe("conflicts and free time", () => {
  it("finds an overlap and ignores back-to-back sessions", () => {
    const taken = [{ date: "2026-12-14", start: "19:00", minutes: 30 }];
    expect(overlapsAny("2026-12-14", "19:15", 30, taken)).not.toBeNull();
    expect(overlapsAny("2026-12-14", "19:30", 30, taken)).toBeNull();
    expect(overlapsAny("2026-12-15", "19:00", 30, taken)).toBeNull();
  });
  it("knows when a session sits inside free time", () => {
    expect(insideFreeTime("2026-12-14", "19:00", 30, evenings)).toBe(true);
    expect(insideFreeTime("2026-12-14", "20:45", 30, evenings)).toBe(false);
    expect(insideFreeTime("2026-12-15", "19:00", 30, evenings)).toBe(false);
  });
});

describe("lesson arc", () => {
  it("names the phases from the words, then from the position", () => {
    expect(phaseOf("Warm up", 0, 4)).toBe("warmup");
    expect(phaseOf("G–C–D changes at 80 bpm", 1, 4)).toBe("practice");
    expect(phaseOf("Check: one run-through without stopping", 2, 4)).toBe("check");
    expect(phaseOf("Note what felt hard", 3, 4)).toBe("reflect");
    expect(phaseOf("Cool down", 2, 4)).toBe("check");
    expect(phaseOf("Scales", 0, 3)).toBe("warmup");
    expect(phaseOf("Scales", 0, 1)).toBe("practice");
  });
  it("squeezes a lesson into ten minutes and keeps every step", () => {
    const steps = [
      { title: "Warm up", minutes: 4 },
      { title: "Main", minutes: 18 },
      { title: "Check", minutes: 4 },
      { title: "Reflect", minutes: 2 },
    ];
    const q = quickSteps(steps, 10);
    expect(q.reduce((a, s) => a + s.minutes, 0)).toBe(10);
    expect(q.every((s) => s.minutes >= 1)).toBe(true);
    expect(q[1]!.minutes).toBeGreaterThan(q[0]!.minutes);
  });
  it("groups the library by level from the plan week", () => {
    expect(levelOfWeek(0, 8)).toBe("Any level");
    expect(levelOfWeek(2, 8)).toBe("Beginner");
    expect(levelOfWeek(5, 8)).toBe("Intermediate");
    expect(levelOfWeek(8, 8)).toBe("Advanced");
  });
});

describe("the person's own day", () => {
  it("is already Saturday in Cyprus when the server's UTC clock still says Friday", () => {
    const at = new Date("2026-12-11T22:41:00Z");
    expect(localNow("UTC", at).date).toBe("2026-12-11");
    expect(localNow("Asia/Nicosia", at)).toEqual({ date: "2026-12-12", minutes: 41 });
    expect(localNow("Not/AZone", at).date).toBe("2026-12-11");
  });
});

describe("slotOnDay: a day named without a time stays that day", () => {
  const base = { today: "2026-12-12", nowMinutes: 8 * 60, minutes: 60, free: evenings, preferStart: "18:30" };
  it("uses their free time when that day has some", () => {
    expect(slotOnDay({ ...base, date: "2026-12-14", taken: [] })).toEqual({ date: "2026-12-14", start: "18:30" });
  });
  it("a Tuesday with no free time marked is still Tuesday, not Wednesday", () => {
    expect(slotOnDay({ ...base, date: "2026-12-15", taken: [] })).toEqual({ date: "2026-12-15", start: "18:30" });
  });
  it("finds a gap around what is planned, later first and then earlier", () => {
    expect(slotOnDay({ ...base, date: "2026-12-15", taken: [{ date: "2026-12-15", start: "18:00", minutes: 60 }] })).toEqual({ date: "2026-12-15", start: "19:00" });
    expect(slotOnDay({ ...base, date: "2026-12-15", taken: [{ date: "2026-12-15", start: "18:00", minutes: 359 }] })).toEqual({ date: "2026-12-15", start: "17:00" });
  });
  it("moves on only when the day is over", () => {
    expect(slotOnDay({ ...base, nowMinutes: 23 * 60, date: "2026-12-12", taken: [] })).toEqual({ date: "2026-12-14", start: "18:30" });
  });
});

describe("slotNear: a taken time asked for", () => {
  const base = { today: "2026-12-12", nowMinutes: 8 * 60, minutes: 30, free: [] as never[] };
  it("keeps the day asked for and takes the nearest free start after the time", () => {
    const taken = [{ date: "2026-12-13", start: "19:00", minutes: 30 }];
    expect(slotNear({ ...base, date: "2026-12-13", start: "19:00", taken })).toEqual({ date: "2026-12-13", start: "19:30" });
  });
  it("never offers today's earlier time, nor a time a finished session still holds", () => {
    const taken = [
      { date: "2026-12-12", start: "10:30", minutes: 30 }, // done early, still on the calendar
      { date: "2026-12-12", start: "11:00", minutes: 60 },
    ];
    expect(slotNear({ ...base, date: "2026-12-12", start: "10:30", taken })).toEqual({ date: "2026-12-12", start: "12:00" });
  });
  it("today, never before now", () => {
    const taken = [{ date: "2026-12-12", start: "07:00", minutes: 30 }];
    const r = slotNear({ ...base, nowMinutes: 9 * 60, date: "2026-12-12", start: "07:00", taken });
    expect(r && r.start > "09:00").toBe(true);
  });
});

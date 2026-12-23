import { describe, expect, it } from "vitest";
import { addDays, daysBetween, minutesToTime, timeToMinutes, weekStart } from "@/lib/utils";
import { streakOf } from "@/app/(app)/(progress)/habits/streak";

describe("dates", () => {
  it("adds days across months, years and clock changes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30"); // EU clocks move on 29 March
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("finds the Monday of a week", () => {
    expect(weekStart("2026-12-10")).toBe("2026-12-07"); // Thursday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday belongs to the same week
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });
  it("counts days and converts times", () => {
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(timeToMinutes("18:30")).toBe(1110);
    expect(minutesToTime(1110 + 45)).toBe("19:15");
  });
});

describe("streaks", () => {
  const set = (...d: string[]) => new Set(d);
  it("counts consecutive days ending today", () => {
    expect(streakOf(set("2026-12-08", "2026-12-09", "2026-12-10"), "2026-12-10")).toBe(3);
  });
  it("keeps yesterday's streak alive until today is over", () => {
    expect(streakOf(set("2026-12-08", "2026-12-09"), "2026-12-10")).toBe(2);
  });
  it("breaks on a missed day", () => {
    expect(streakOf(set("2026-12-06", "2026-12-08"), "2026-12-10")).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "@/lib/quick-add";

const today = "2026-12-10"; // a Thursday
const goals = [
  { id: "g_guitar", hobby: "Guitar", label: "Гитара" },
  { id: "g_run", hobby: "Running", label: "Бег" },
  { id: "g_draw", hobby: "Drawing", label: "Рисование" },
];
const p = (text: string) => parseQuickAdd(text, { today, goals });

describe("quick add", () => {
  it("reads goal, day, time, length and keeps the rest as the title", () => {
    expect(p("Guitar tomorrow 7pm 30 min scales")).toMatchObject({ goalId: "g_guitar", date: "2026-12-11", start: "19:00", minutes: 30, title: "scales" });
  });
  it("understands weekdays, 'at 7' as the evening, and longer durations", () => {
    expect(p("Running friday at 7 for 45 minutes")).toMatchObject({ goalId: "g_run", date: "2026-12-11", start: "19:00", minutes: 45 });
    expect(p("practice next monday 8am")).toMatchObject({ date: "2026-12-14", start: "08:00", title: "practice" });
    expect(p("thursday 18:30")).toMatchObject({ date: "2026-12-17" }); // today is Thursday: the next one
  });
  it("reads dates written as numbers or with a month name", () => {
    expect(p("12 dec 18:30 1h")).toMatchObject({ date: "2026-12-12", start: "18:30", minutes: 60 });
    expect(p("25/12 2pm")).toMatchObject({ date: "2026-12-25", start: "14:00" });
    expect(p("5 jan")).toMatchObject({ date: "2027-01-05" }); // already past this year: next year
  });
  it("tells a time from a date", () => {
    expect(p("scales 19.30")).toMatchObject({ start: "19:30", date: null, title: "scales" });
    expect(p("tonight #drawing")).toMatchObject({ goalId: "g_draw", date: today, start: "19:00" });
  });
  it("works in Russian", () => {
    expect(p("Гитара завтра в 19:00 на 40 минут аккорды")).toMatchObject({ goalId: "g_guitar", date: "2026-12-11", start: "19:00", minutes: 40, title: "аккорды" });
    expect(p("через 3 дня в 7 вечера бег")).toMatchObject({ goalId: "g_run", date: "2026-12-13", start: "19:00" });
    expect(p("в пятницу в 12 дня 1 час")).toMatchObject({ date: "2026-12-11", start: "12:00", minutes: 60 });
  });
  it("marks every recognised piece for highlighting, without overlaps", () => {
    const r = p("Guitar tomorrow 7pm 30 min scales");
    expect(r.tokens.map((t) => t.kind).sort()).toEqual(["date", "duration", "goal", "time"]);
    for (const a of r.tokens) for (const b of r.tokens) if (a !== b) expect(a.end <= b.start || b.end <= a.start).toBe(true);
  });
});

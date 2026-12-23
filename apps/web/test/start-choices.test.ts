import { describe, expect, it } from "vitest";
import { parseChoices } from "@/lib/start-choices";

const NOW = Date.UTC(2026, 11, 23, 12);
const HOUR = 3_600_000;
const kept = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ hobby: "Guitar", target: "Play 5 songs", level: "Beginner", deadline: "2027-02-17", minutes: 25, perWeek: 3, free: ["0:evening", "2:evening"], at: NOW - HOUR, ...over });

describe("the answers a visitor keeps before the account", () => {
  it("come back within a day, without the time stamp", () => {
    expect(parseChoices(kept(), NOW)).toEqual({ hobby: "Guitar", target: "Play 5 songs", level: "Beginner", deadline: "2027-02-17", minutes: 25, perWeek: 3, free: ["0:evening", "2:evening"] });
    expect(parseChoices(kept({ at: NOW - 23 * HOUR }), NOW)).not.toBeNull();
  });
  it("are forgotten after a day", () => {
    expect(parseChoices(kept({ at: NOW - 25 * HOUR }), NOW)).toBeNull();
    expect(parseChoices(kept({ at: undefined }), NOW)).toBeNull();
  });
  it("are ignored when somebody changed them into something the planner cannot use", () => {
    for (const bad of ["", "not json", "null", "[]", kept({ hobby: "" }), kept({ hobby: "x".repeat(41) }), kept({ target: 5 }), kept({ deadline: "soon" }), kept({ minutes: 5 }), kept({ perWeek: 9 }), kept({ free: "evenings" })])
      expect(parseChoices(bad, NOW), bad.slice(0, 40)).toBeNull();
  });
  it("keep only free times that exist", () => {
    expect(parseChoices(kept({ free: ["0:evening", "7:evening", "1:night", 3, "6:morning"] }), NOW)!.free).toEqual(["0:evening", "6:morning"]);
  });
});

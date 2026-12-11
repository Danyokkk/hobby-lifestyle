import { describe, expect, it, vi } from "vitest";
import { mashedWord, quickGoalCheck, reasonText, type GoalReason } from "@/lib/goal-check";
import { RU } from "@/lib/i18n";

let aiText = "";
vi.mock("@/server/ai/openai", () => ({
  aiSettings: async () => ({ key: aiText ? "test" : "", assistantEffort: "low" }),
  completeText: async () => aiText,
}));

describe("goal check rules", () => {
  it.each([
    ["Chess", "akwhdojawhdoiajwdpojawpdojaw[pd"],
    ["Chess", "asdfasdf"],
    ["Guitar", "qwerty"],
    ["Гитара", "фывапролдж"],
    ["Guitar", "!!!???###???"],
    ["Guitar", "jjjjjjj"],
    ["Guitar", "sdfghjkl zxcvb"],
    ["Guitar", "    "],
    ["Guitar", "ab"],
    ["asdfgh", undefined],
    ["", undefined],
  ])("stops %s / %s", (hobby, target) => {
    expect(quickGoalCheck(hobby, target).verdict).toBe("invalid");
  });

  it.each([
    ["Chess", "i want to become smarter in chess and win beginners in chess"],
    ["Guitar", "Play 5 songs around a campfire by March"],
    ["Running", "Run 5 km without stopping"],
    ["Гитара", "Научиться играть 5 песен у костра"],
    ["Languages", "Говорить по-испански свободно в поездке"],
    ["Photography", "Build a property photography portfolio"],
    ["Guitar", "rhythm guitar strumming in 4/4"],
    ["C++", "Write a small game"],
    ["Go", "Beat the 9x9 bot"],
    ["D&D", "Run my first one-shot as a dungeon master"],
    ["Knitting", "Knit a scarf"],
    ["Cooking", "Cook couscous like in Morocco"],
  ])("lets %s / %s through", (hobby, target) => {
    expect(quickGoalCheck(hobby, target).verdict).toBe("ok");
  });

  it("does not flag real words that touch a keyboard row", () => {
    for (const w of ["property", "liberty", "пролог", "strengths", "rhythm", "banana", "Смитсон"]) expect(mashedWord(w), w).toBe(false);
  });

  it("has a Russian text for every reason", () => {
    const reasons: GoalReason[] = ["gibberish", "too_short", "not_hobby", "unsafe", "mismatch", "unclear"];
    for (const r of reasons) expect(RU[reasonText(r)], r).toBeTruthy();
  });
});

describe("goal check with the AI", () => {
  it("reads the AI's verdict and caches nothing on a bad answer", async () => {
    const { checkGoal, parseCheck } = await import("@/server/planner/check");
    expect(parseCheck('{"verdict":"invalid","reason":"not_hobby","message":"Pick a skill.","suggestions":["Learn 3 chords","x"]}')).toEqual({
      verdict: "invalid",
      reason: "not_hobby",
      message: "Pick a skill.",
      suggestions: ["Learn 3 chords"],
      by: "ai",
    });
    expect(parseCheck("sure! here you go")).toBeNull();
    expect(parseCheck('{"verdict":"maybe"}')).toBeNull();

    aiText = '{"verdict":"vague","reason":"unclear","message":"Say what you want to reach.","suggestions":["Win 3 games against beginners"]}';
    const vague = await checkGoal("Chess", "get better at it");
    expect(vague.verdict).toBe("vague");
    expect(vague.suggestions).toEqual(["Win 3 games against beginners"]);

    // An unreadable AI answer never blocks a real goal: the rules decide.
    aiText = "I am not sure";
    expect((await checkGoal("Guitar", "Play Wonderwall by summer")).verdict).toBe("ok");
    // Random letters never reach the AI.
    aiText = '{"verdict":"ok","reason":"ok"}';
    expect((await checkGoal("Chess", "akwhdojawhdoiajwdpojawpdojaw[pd")).verdict).toBe("invalid");
  });
});

import { describe, expect, it, vi } from "vitest";

// The AI's lines as they really vary between runs: "lessons" instead of "sessions", "name" instead of
// "title", plain-string steps, null tips, decimal minutes, an over-long title.
const LINES = [
  { type: "summary", text: "Three sessions a week from rules to a real game." },
  ...[1, 2].map((week) => ({ type: "milestone", week, title: `Milestone ${week}`, detail: "" })),
  { type: "week", week: 1, sessions: [{ title: "Board basics", detail: "Learn the moves.", steps: [{ title: "Set up", minutes: 7.5, tip: null }], resources: [{ title: "Chess.com lessons", url: "", kind: "App", source: "Chess.com" }] }] },
  { type: "week", week: 2, lessons: [{ name: "Forks".padEnd(120, "!"), steps: ["Find forks", "Play it out"], resource: { name: "Lichess puzzles" } }, { detail: "no title, dropped" }] },
].map((l) => JSON.stringify(l) + "\n");

vi.mock("@/server/ai/openai", () => ({
  AIError: class extends Error {},
  aiSettings: async () => ({ key: "test", plannerEffort: "low" }),
  streamResponse: async function* () {
    for (const l of LINES) yield { type: "delta", text: l };
  },
}));

describe("AI plan parsing", () => {
  it("keeps the AI's lessons even when their JSON varies", async () => {
    const { aiDraft } = await import("@/server/planner");
    const gen = aiDraft({ hobby: "Chess", target: "Win a game", level: "Beginner", deadline: "2027-02-05", minutes: 30, perWeek: 2, freeSlots: [] }, 2);
    let r = await gen.next();
    while (!r.done) r = await gen.next();
    const [w1, w2] = r.value.weeks;
    expect(w1!.sessions[0]!.title).toBe("Board basics");
    expect(w1!.sessions[0]!.steps[0]).toEqual({ title: "Set up", minutes: 8 });
    expect(w2!.sessions[0]!.title.startsWith("Forks")).toBe(true);
    expect(w2!.sessions[0]!.title.length).toBeLessThanOrEqual(90);
    expect(w2!.sessions[0]!.steps.map((s) => s.title)).toEqual(["Find forks", "Play it out"]);
    expect(w2!.sessions[0]!.resources[0]!.title).toBe("Lichess puzzles");
    expect(w1!.milestone.title).toBe("Milestone 1");
    expect(w1!.sessions).toHaveLength(2); // padded to perWeek from the built-in plan
  });
});

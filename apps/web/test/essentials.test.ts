import { describe, expect, it } from "vitest";
import { essentialItems, essentialsFor, knownUrl, withEssentials } from "@/server/coach/essentials";
import { builtinDraft, resolveResource } from "@/server/planner";

describe("go-to resources", () => {
  it("puts Lichess Learn first for chess, in any spelling of the hobby", () => {
    for (const h of ["Chess", "chess", "Chess club"]) expect(essentialsFor(h)[0]!.url).toBe("https://lichess.org/learn");
    expect(essentialsFor("Underwater basket weaving")).toEqual([]);
  });

  it("sends lessons that name a known source to the real page, never to an invented link", () => {
    expect(knownUrl("Chess", { title: "Lichess puzzles", source: "Lichess", url: "" })).toBe("https://lichess.org/training");
    expect(knownUrl("Chess", { title: "Learn the moves", source: "Lichess Learn", url: "" })).toBe("https://lichess.org/learn");
    expect(knownUrl("Chess", { title: "Beginner lessons", source: "Chess.com", url: "" })).toBe("https://www.chess.com/lessons");
    expect(resolveResource("Chess", { title: "Logical Chess: Move by Move", source: "Irving Chernev", kind: "Book", url: "https://made.up/page" }).url).toMatch(/^https:\/\/www\.google\.com\/search/);
    expect(resolveResource("Guitar", { title: "Beginner course", source: "JustinGuitar", kind: "Video", url: "" }).url).toContain("justinguitar.com");
  });

  it("leads the library with the essentials and drops duplicates", () => {
    const ai = [
      { title: "Lichess learn", url: "https://lichess.org/learn/", kind: "course" as const, source: "Lichess", why: "", free: true, week: 0 },
      { title: "Forks explained", url: "https://www.youtube.com/watch?v=abcdefghijk", kind: "video" as const, source: "X", why: "", free: true, week: 2 },
    ];
    const lib = withEssentials("Chess", ai, "ru");
    expect(lib[0]!.url).toBe("https://lichess.org/learn");
    expect(lib.filter((x) => x.url.includes("lichess.org/learn"))).toHaveLength(1);
    expect(lib.at(-1)!.title).toBe("Forks explained");
    expect(essentialItems("Chess", "ru")[0]!.why).toMatch(/[а-я]/);
  });

  it("gives the built-in chess plan real links instead of search pages", () => {
    const d = builtinDraft({ hobby: "Chess", target: "Win against beginners", level: "Beginner", deadline: "2027-01-31", minutes: 60, perWeek: 4, freeSlots: [] }, 4);
    // Books have no free page: a search for the title is the honest link for them.
    const urls = d.weeks.flatMap((w) => w.sessions.flatMap((s) => s.resources.filter((r) => r.kind !== "Book").map((r) => r.url)));
    expect(urls.some((u) => u.startsWith("https://lichess.org/"))).toBe(true);
    expect(urls.every((u) => !u.includes("/search?") && !u.includes("/results?"))).toBe(true);
    const cooking = builtinDraft({ hobby: "Cooking", target: "Cook 10 dinners", level: "Beginner", deadline: "2027-01-31", minutes: 45, perWeek: 2, freeSlots: [] }, 4);
    expect(cooking.weeks[0]!.sessions[0]!.resources[0]!.url).not.toContain("youtube.com/results");
  });
});

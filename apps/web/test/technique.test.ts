import { describe, expect, it } from "vitest";
import { lessonAnswer, lessonFallback } from "@/lib/technique";

const step = { title: "Chord changes", tip: "G to C, slowly", minutes: 10 };

describe("lesson help without a model", () => {
  it("answers chords with a chord checklist, in English and Russian", () => {
    const en = lessonAnswer({ message: "help with chords", hobby: "Guitar", lang: "en", phase: "practice", step })!;
    expect(en.text).toMatch(/fret/);
    expect(en.visual).toMatchObject({ kind: "checklist", title: "Chord check" });
    const ru = lessonAnswer({ message: "помоги с аккордами", hobby: "Guitar", lang: "ru", phase: "practice", step })!;
    expect(ru.text).toMatch(/лад/);
    expect(ru.visual).toMatchObject({ kind: "checklist", title: "Проверка аккорда" });
  });

  it("checks technique for the step, matched to the kind of hobby", () => {
    const g = lessonAnswer({ message: "Check my technique for this step", hobby: "Guitar", lang: "en", phase: "practice", step })!;
    expect(g.text).toContain("Chord changes");
    expect(g.visual).toMatchObject({ kind: "checklist", title: "Technique check" });
    expect((g.visual as { items: string[] }).items.join(" ")).toMatch(/Fingertips/);
    const run = lessonAnswer({ message: "is my form right?", hobby: "Running", lang: "en", phase: "practice", step: { title: "Easy run", minutes: 20 } })!;
    expect((run.visual as { items: string[] }).items.join(" ")).toMatch(/breathing/i);
  });

  it("puts a metronome or a breathing guide on screen when that helps", () => {
    expect(lessonAnswer({ message: "my rhythm is off", hobby: "Piano", lang: "en", phase: "practice", step })!.visual).toMatchObject({ kind: "metronome" });
    expect(lessonAnswer({ message: "как дышать?", hobby: "Yoga", lang: "ru", phase: "warmup", step })!.visual).toMatchObject({ kind: "breathing" });
  });

  it("puts safety first and knows what comes next", () => {
    expect(lessonAnswer({ message: "my finger hurts", hobby: "Guitar", lang: "en", phase: "practice", step })!.text).toMatch(/Stop if it hurts/);
    expect(lessonAnswer({ message: "what's next?", hobby: "Guitar", lang: "en", phase: "practice", step, next: { title: "Play the song" } })!.text).toContain("Play the song");
  });

  it("never falls back to a generic line in a lesson", () => {
    expect(lessonAnswer({ message: "hmm", hobby: "Guitar", lang: "en", phase: "practice", step })).toBeNull();
    expect(lessonFallback({ hobby: "Guitar", lang: "en", phase: "practice", step })).toContain("Chord changes");
    expect(lessonFallback({ hobby: "Guitar", lang: "ru", phase: "practice", step })).toMatch(/метроном/);
  });
});

import { describe, expect, it } from "vitest";
import { asLang, browserLang, pickedLang, visitorLang } from "@/lib/visitor-lang";
import { builtinDraft } from "@/server/planner";
import { RU_LESSONS } from "@/server/planner/russian";
import catalog from "@/server/planner/catalog.json";

const from = (accept?: string, cookie?: string) => new Headers({ ...(accept ? { "accept-language": accept } : {}), ...(cookie ? { cookie } : {}) });

describe("the language of a visitor", () => {
  it("follows the browser's own order", () => {
    expect(browserLang(from("ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7"))).toBe("ru");
    expect(browserLang(from("en-US,en;q=0.9,ru;q=0.8"))).toBe("en");
    expect(browserLang(from("uk-UA,uk;q=0.9,ru;q=0.8,en;q=0.5"))).toBe("ru");
    expect(browserLang(from("en;q=0.3, ru;q=0.7"))).toBe("ru");
  });
  it("is English for other languages, no list, or a broken one", () => {
    for (const list of [undefined, "", "el-GR,el;q=0.9", "*", "ru;q=0", "ru;q=abc", ";;,,q=1", "rum,ro;q=0.8"]) expect(browserLang(from(list)), String(list)).toBe("en");
  });
  it("a language picked by hand wins, and anything else in the cookie is ignored", () => {
    expect(visitorLang(from("en-US", "tz=Asia%2FNicosia; lang=ru"))).toBe("ru");
    expect(visitorLang(from("ru-RU", "lang=en; tz=UTC"))).toBe("en");
    expect(visitorLang(from("ru-RU", "lang=xx"))).toBe("ru");
    expect(pickedLang(from("ru-RU", "slang=en"))).toBeNull();
    expect(asLang(["ru", "en"])).toBeNull();
  });
});

describe("the demo's lessons in Russian", () => {
  it("match the English ones one for one", () => {
    for (const [hobby, ru] of Object.entries(RU_LESSONS)) {
      const en = (catalog.catalog as unknown as Record<string, { stages: string[][]; tasks: string[][] }>)[hobby]!;
      expect(ru.stages.length, hobby).toBe(en.stages.length);
      expect(ru.tasks.length, hobby).toBe(en.tasks.length);
      ru.tasks.forEach(([, detail], i) => expect(detail.match(/\{\w+\}/g), detail).toEqual(en.tasks[i]![1]!.match(/\{\w+\}/g)));
    }
  });
  it("leave no English and no unfilled text", () => {
    for (const hobby of ["Guitar", "Running"]) {
      const d = builtinDraft({ hobby, target: "Цель", level: "Beginner", deadline: "2027-02-28", minutes: 30, perWeek: 3, freeSlots: [] }, 8, "ru");
      const said = [d.summary, ...d.skills, ...d.weeks.flatMap((w) => [w.milestone.title, w.milestone.detail, ...w.sessions.flatMap((s) => [s.title, s.detail, ...s.steps.flatMap((x) => [x.title, x.tip ?? ""])])])];
      for (const text of said) {
        expect(text).not.toMatch(/[{}]|undefined/);
        expect(text.replace(/\bEm\b/g, ""), text).not.toMatch(/[a-z]{2,}/i); // Em is a chord
      }
    }
  });
  it("stay English for everyone else", () => {
    const d = builtinDraft({ hobby: "Guitar", target: "Play", level: "Beginner", deadline: "2027-02-28", minutes: 30, perWeek: 3, freeSlots: [] }, 8);
    expect(JSON.stringify(d)).not.toMatch(/[а-яё]/i);
  });
});

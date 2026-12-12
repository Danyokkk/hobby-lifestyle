import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { plural, RU, translate } from "@/lib/i18n";

const SRC = path.join(__dirname, "../src");
function literals(): Set<string> {
  const keys = new Set<string>();
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !p.endsWith("i18n-client.tsx")) {
        const s = fs.readFileSync(p, "utf8");
        for (const m of s.matchAll(/\b(?:t|tr|translate)\(\s*("(?:[^"\\]|\\.)*")/g)) keys.add(JSON.parse(m[1]!));
      }
    }
  };
  walk(SRC);
  return keys;
}

describe("Russian interface", () => {
  it("has a Russian text for every t(\"…\") in the code", () => {
    const missing = [...literals()].filter((k) => !(k in RU));
    expect(missing).toEqual([]);
  });
  it("keeps placeholders in both languages", () => {
    for (const [en, ru] of Object.entries(RU)) {
      const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(names(ru), en).toEqual(names(en));
    }
  });
  it("fills placeholders and falls back to English", () => {
    expect(translate("Level {n}", "ru", { n: 4 })).toBe("Уровень 4");
    expect(translate("Level {n}", "en", { n: 4 })).toBe("Level 4");
    expect(translate("Some text nobody translated", "ru")).toBe("Some text nobody translated");
  });
  it("uses Russian plural forms", () => {
    expect([1, 2, 5, 11, 21, 22].map((n) => plural(n, "ru", ["day", "days"], ["день", "дня", "дней"]))).toEqual(["день", "дня", "дней", "дней", "день", "дня"]);
    expect(plural(1, "en", ["day", "days"], ["", "", ""])).toBe("day");
  });
});

describe("English and Russian, whatever the app's language", () => {
  it("detects the language a message is written in", async () => {
    const { detectLang } = await import("@/lib/i18n");
    expect(detectLang("Move my session to tomorrow")).toBe("en");
    expect(detectLang("Перенеси занятие на завтра")).toBe("ru");
    expect(detectLang("перенеси guitar на завтра в 19:00")).toBe("ru");
    expect(detectLang("Move гитара to Friday evening")).toBe("en");
    expect(detectLang("19:00 👍")).toBeNull();
  });
});

describe("live lesson cues", () => {
  it("every hobby family and phase has at least two cues, in English and in Russian", async () => {
    const { liveCues, cueQuestion, closingCue } = await import("@/lib/cues");
    for (const hobby of ["Guitar", "Гитара", "Running", "Бег", "Drawing", "Spanish", "Cooking", "Origami"])
      for (const phase of ["warmup", "practice", "check", "reflect"] as const) {
        const en = liveCues(hobby, phase, "en");
        const ru = liveCues(hobby, phase, "ru");
        expect(en.length).toBeGreaterThanOrEqual(2);
        expect(ru.length).toBe(en.length);
        expect(ru.every((c) => /[а-яё]/i.test(c))).toBe(true);
        expect(en.every((c) => !/[а-яё]/i.test(c))).toBe(true);
        expect(cueQuestion(phase, "ru")).toMatch(/[а-яё]/i);
      }
    expect(liveCues("Гитара", "warmup", "ru")[0]).toBe(liveCues("Guitar", "warmup", "ru")[0]);
    expect(closingCue("en")).toContain("30 seconds");
  });
});

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { plural, RU, translate } from "@/lib/i18n";
import { PUBLIC_RU } from "@/lib/i18n-public";

const SRC = path.join(__dirname, "../src");
/** The home and sign-in pages use their own small dictionary; every other file uses the app's. */
function literals(pages: "app" | "public"): Set<string> {
  const keys = new Set<string>();
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !/(i18n-client|public-lang)\.tsx$/.test(p)) {
        const s = fs.readFileSync(p, "utf8");
        if (s.includes("usePublicT(") !== (pages === "public")) continue;
        for (const m of s.matchAll(/\b(?:t|tr|translate|pageTitle)\(\s*("(?:[^"\\]|\\.)*")/g)) keys.add(JSON.parse(m[1]!));
      }
    }
  };
  walk(SRC);
  return keys;
}

describe("Russian interface", () => {
  it("has a Russian text for every t(\"…\") in the code", () => {
    const missing = [...literals("app")].filter((k) => !(k in RU));
    expect(missing).toEqual([]);
    const open = literals("public");
    expect(open.size).toBeGreaterThan(50);
    expect([...open].filter((k) => !(k in PUBLIC_RU))).toEqual([]);
  });
  it("has no pop-up message that skips the translation (the admin page is English only)", () => {
    const plain: string[] = [];
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir)) {
        const p = path.join(dir, f);
        if (f === "admin") continue;
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f)) for (const m of fs.readFileSync(p, "utf8").matchAll(/toast(?:\.\w+)?\(\s*["'`][A-Za-z][^\n]{0,60}|description: ["'`][A-Z][^\n]{0,60}\.\.\.action/g)) plain.push(`${f}: ${m[0]}`);
      }
    };
    walk(SRC);
    expect(plain).toEqual([]);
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

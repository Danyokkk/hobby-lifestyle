import { describe, expect, it } from "vitest";
import { goalIcon, habitIcon, iconKey, ICON_KEYS } from "@/lib/icons";
import { stripEmoji } from "@/lib/utils";
import { HOBBIES } from "@hobby/config";

describe("icon registry", () => {
  it("every built-in hobby has a real icon (never the fallback)", () => {
    for (const h of HOBBIES) {
      expect(ICON_KEYS).toContain(h.icon);
      expect(h.icon).not.toBe("sparkle");
    }
  });
  it("converts emoji saved before the icon system", () => {
    expect(iconKey("🎸")).toBe("guitar");
    expect(iconKey("♟️")).toBe("chess");
    expect(iconKey("✅")).toBe("check");
    expect(iconKey("📝")).toBe("journal");
  });
  it("guesses from custom hobby names, in English and Russian", () => {
    expect(goalIcon("Ukulele")).toBe("guitar");
    expect(goalIcon("Bouldering")).toBe("climbing");
    expect(goalIcon("Шахматы")).toBe("chess");
    expect(goalIcon("Бег по утрам")).toBe("running");
    expect(goalIcon("Watercolor painting")).toBe("painting");
    expect(goalIcon("Something unusual")).toBe("sparkle");
    expect(goalIcon("Chess", "chess")).toBe("chess");
  });
  it("does not match words hidden inside other words", () => {
    expect(goalIcon("Growing tomatoes")).not.toBe("swimming");
    expect(habitIcon(undefined, "Start the day calm")).toBe("check");
  });
  it("habits default to a check, and keep a picked icon", () => {
    expect(habitIcon(undefined, "Floss")).toBe("check");
    expect(habitIcon("yoga", "Anything")).toBe("yoga");
    expect(habitIcon("🧘", "Stretch")).toBe("yoga");
  });
});

describe("stripEmoji", () => {
  it("removes emoji, skin tones and joiners but keeps text and symbols", () => {
    expect(stripEmoji("All caught up 🎉")).toBe("All caught up ");
    expect(stripEmoji("👍🏽 nice")).toBe(" nice");
    expect(stripEmoji("Play 5 songs · G–C–D")).toBe("Play 5 songs · G–C–D");
    expect(stripEmoji('{"title":"Chord drill 🎸"}')).toBe('{"title":"Chord drill "}');
  });
});

import { describe, expect, it } from "vitest";
import { publicName } from "@/lib/utils";

describe("how a person appears to others", () => {
  it("shows the first name and an initial", () => {
    expect(publicName("Maria Ivanova")).toBe("Maria I.");
    expect(publicName("  Анна  Петровна Иванова ")).toBe("Анна И.");
    expect(publicName("Sam")).toBe("Sam");
  });
  it("never shows an address, and always has something to show", () => {
    expect(publicName("someone@example.test")).toBe("someone");
    expect(publicName("   ")).toBe("Friend");
  });
});

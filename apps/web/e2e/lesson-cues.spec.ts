import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * The coach's live comments on the lesson screen: they appear at different places around the timer,
 * change while you practise, are about you (your notes, your chats with the coach), never cover the
 * clock or the controls, and tapping one asks the coach. In a lesson the coach answers about the step
 * even without the AI (chords, a technique check), with something on screen.
 */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function boxes(l: Locator) {
  const out: (Box & { text: string })[] = [];
  for (const el of await l.all()) {
    const b = await el.boundingBox().catch(() => null);
    if (b) out.push({ ...b, text: ((await el.textContent().catch(() => "")) ?? "").trim() });
  }
  return out;
}

for (const [name, w, h] of [["phone", 390, 844], ["desktop", 1440, 900]] as const) {
  test(`live comments around the timer (${name}): personal, changing, clear of the clock, tap to ask`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: h });
    await startDemo(page);
    // Something they asked the coach earlier comes back in the lesson.
    await page.evaluate(() => fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "how do I keep my wrist relaxed?", page: "/today" }) }).then((r) => r.text()));
    await page.goto("/lesson/next");
    const cues = page.locator('[data-ai-id="live-cue"]');
    await expect(cues.first()).toBeVisible();
    // From the demo's last note ("the B string buzzes").
    await expect(cues.filter({ hasText: /From your notes/ }).first()).toBeVisible({ timeout: 12_000 });
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

    const clock = page.locator(".tabular").filter({ hasText: /^\d{2}:\d{2}$/ }).first();
    const pause = page.getByRole("button", { name: "Pause" });
    const seen = new Set<string>();
    const spots = new Set<string>();
    let chat = false;
    for (let i = 0; i < 22 && (seen.size < 4 || spots.size < 3 || !chat); i++) {
      const c = (await clock.boundingBox())!;
      const p = (await pause.boundingBox())!;
      for (const b of await boxes(cues)) {
        seen.add(b.text);
        spots.add(`${Math.round(b.x / 40)}:${Math.round(b.y / 40)}`);
        if (/From your chat/.test(b.text)) chat = true;
        expect(overlap(b, c), `"${b.text}" covers the clock`).toBe(false);
        expect(overlap(b, p), `"${b.text}" covers Pause`).toBe(false);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(w + 1);
        expect(b.y + b.height).toBeLessThanOrEqual(h);
      }
      await page.waitForTimeout(1500);
    }
    expect(seen.size, [...seen].join(" | ")).toBeGreaterThanOrEqual(4);
    expect(spots.size).toBeGreaterThanOrEqual(3);
    expect(chat, [...seen].join(" | ")).toBe(true);

    await cues.first().click();
    await expect(page.getByText(/Tell me more about this|How should I warm up for this step\?|Check my technique for this step/).last()).toBeVisible();
  });
}

test("the lesson coach helps with the step without the AI: chords and a technique check, on screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await page.goto("/lesson/next");
  const input = page.getByPlaceholder(/Ask your coach/);
  await input.fill("help with chords");
  await input.press("Enter");
  await expect(page.getByText("Chord check")).toBeVisible();
  await expect(page.getByText(/fingertips just behind the fret/i).first()).toBeVisible();
  await expect(page.getByText(/I can still help with quick actions/)).toHaveCount(0);
  await input.fill("Check my technique for this step");
  // While the last answer is still being saved, Enter leaves the text in the box: press it again, like a person would.
  await expect(async () => {
    await input.press("Enter");
    await expect(input).toHaveValue("", { timeout: 500 });
  }).toPass();
  await expect(page.getByText("Technique check")).toBeVisible();
});

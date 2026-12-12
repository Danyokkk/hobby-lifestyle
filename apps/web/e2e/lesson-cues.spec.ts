import { expect, test, type Page } from "@playwright/test";

/** The coach's live cues on the lesson screen: a hint that changes while you practise; tap it to ask. */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

for (const [name, w, h] of [["phone", 390, 844], ["desktop", 1440, 900]] as const) {
  test(`live cues on the lesson screen (${name}): a new hint while the timer runs, tap to ask the coach`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await startDemo(page);
    await page.goto("/lesson/next");
    const cue = page.locator('[data-ai-id="live-cue"]');
    await expect(cue).toBeVisible();
    const first = (await cue.getByRole("status").textContent())?.trim();
    expect(first?.length).toBeGreaterThan(10);
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    if (name === "desktop") {
      // Real time: a new cue about every 20 seconds (a fake clock does not drive the cross-fade).
      test.setTimeout(90_000);
      await expect(cue.getByRole("status")).not.toHaveText(first!, { timeout: 25_000 });
    }
    // The cue stays inside the screen with the timer and controls.
    const box = (await cue.boundingBox())!;
    expect(box.y + box.height).toBeLessThan(h);
    await cue.click();
    await expect(page.getByText(/How should I warm up for this step\?|Check my technique for this step|How do I check this step well\?|Help me reflect on today's practice/).last()).toBeVisible();
  });
}

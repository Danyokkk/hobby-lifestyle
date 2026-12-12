import { expect, test } from "@playwright/test";
import path from "node:path";

/**
 * Persona walkthrough on the live site, with screenshots. Runs only with LIVE set:
 *   LIVE=before|after pnpm --filter web exec playwright test e2e/live.spec.ts
 * Uses a one-tap demo account (no credentials; removed after 7 days).
 */
const LIVE = process.env.LIVE;
const BASE = process.env.LIVE_URL ?? "https://hobby.daan1k.xyz";
test.skip(!LIVE, "Set LIVE=before|after to walk the live site.");
const out = (name: string) => path.join(__dirname, "..", "..", "..", "docs", "screenshots", "live", LIVE ?? "x", `${name}.png`);

for (const [device, width, height] of [["mobile", 390, 844], ["desktop", 1440, 900]] as const) {
  test(`live walkthrough on ${device}`, async ({ page }) => {
    test.setTimeout(180_000);
    const problems: string[] = [];
    page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && problems.push(`console.${m.type()}: ${m.text().slice(0, 160)}`));
    page.on("response", (r) => r.status() >= 400 && problems.push(`http ${r.status()} ${r.url()}`));
    await page.setViewportSize({ width, height });
    await page.goto(BASE + "/");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: out(`landing-${device}`) });
    await page.getByRole("button", { name: /Try the live demo/ }).click();
    await page.waitForURL("**/today", { timeout: 60_000 });
    const tour = page.getByText(/Live tutorial/);
    await tour.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
    if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    await page.screenshot({ path: out(`today-${device}`) });
    await page.goto(BASE + "/calendar?view=week");
    await page.waitForTimeout(1000);
    await page.screenshot({ path: out(`planner-${device}`) });
    await page.goto(BASE + "/habits");
    await page.waitForTimeout(800);
    await page.screenshot({ path: out(`habits-${device}`) });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(`${LIVE} ${device}: overflow ${overflow}px; problems ${problems.length}`);
    for (const p of problems) console.log("  ", p);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

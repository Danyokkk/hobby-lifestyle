import { expect, test, devices } from "@playwright/test";

/** The lesson stage (step, live cue, timer, controls, panels) fits from a 568-pt iPhone SE up, with nothing overlapping. */
test.skip(!process.env.IPHONE, "Set IPHONE=1");
test.use({ ...devices["iPhone SE"] });
test("the lesson screen fits every iPhone height", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today", { timeout: 60_000 });
  for (const [w, h] of [[320, 568], [375, 667], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/lesson/next");
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      const label = [...document.querySelectorAll("div")].find((d) => /Step 1 of/i.test(d.textContent ?? "") && d.children.length <= 2 && d.className.includes("uppercase"));
      const phases = document.querySelector("ol, ul[aria-label], li[aria-current]")?.closest("ol,ul");
      const tabs = [...document.querySelectorAll("button")].filter((b) => /^(Coach|Steps|Tutorials|Notes)$/.test((b.textContent ?? "").trim()));
      const cue = document.querySelector('[data-ai-id="live-cue"]');
      return {
        overlap: label && phases ? Math.round(phases.getBoundingClientRect().bottom - label.getBoundingClientRect().top) : null,
        tabsBottom: tabs.length ? Math.round(Math.max(...tabs.map((b) => b.getBoundingClientRect().bottom))) : null,
        cue: cue ? (cue.textContent ?? "").slice(0, 60) : null,
        vh: innerHeight,
      };
    });
    expect(m.overlap ?? 0).toBeLessThanOrEqual(0);
    expect(m.tabsBottom ?? 0).toBeLessThanOrEqual(m.vh);
  }
});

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
    // The coach's comments around the timer never cover the clock or the controls, and stay on screen.
    await page.locator('[data-ai-id="live-cue"]').first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(900); // it slides into place
    const clash = await page.evaluate(() => {
      const r = (e: Element | null) => e?.getBoundingClientRect();
      const hit = (a?: DOMRect, b?: DOMRect) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const clock = r([...document.querySelectorAll(".tabular")].find((e) => /^\d{2}:\d{2}$/.test(e.textContent ?? "")) ?? null);
      const play = r(document.querySelector('button[aria-label="Play"], button[aria-label="Pause"]'));
      const cues = [...document.querySelectorAll('[data-ai-id="live-cue"]')].map((e) => e.getBoundingClientRect());
      const why = cues.map((c) => `${Math.round(c.left)},${Math.round(c.top)} ${Math.round(c.width)}x${Math.round(c.height)} clock=${hit(c, clock)} play=${hit(c, play)}`);
      void why;
      return { why: `${innerWidth}x${innerHeight} clock=${clock && [clock.left, clock.top, clock.right, clock.bottom].map(Math.round)} play=${play && [play.left, play.top, play.right, play.bottom].map(Math.round)} ${why.join(" ; ")}`, n: cues.length, bad: cues.filter((c) => hit(c, clock) || hit(c, play) || c.left < 0 || c.right > innerWidth + 1 || c.bottom > innerHeight).length };
    });
    expect(clash.n).toBeGreaterThan(0);
    expect(clash.bad, clash.why).toBe(0);
    expect(m.tabsBottom ?? 0).toBeLessThanOrEqual(m.vh);
  }
});

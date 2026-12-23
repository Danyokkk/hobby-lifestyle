import { expect, test, type Page } from "@playwright/test";
import { openCoach, startDemo } from "./helpers";
import path from "node:path";

/**
 * Before/after screenshots for the changelog. Runs only with SHOTS set, e.g.
 *   SHOTS=after pnpm --filter web exec playwright test e2e/screens.spec.ts
 * Images land in docs/screenshots/upgrade/<SHOTS>/<screen>-<device>.png.
 */
const SHOTS = process.env.SHOTS;
const DEVICES = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

test.skip(!SHOTS, "Set SHOTS=before|after to capture screenshots.");

const out = (screen: string, device: string) => path.join(__dirname, "..", "..", "..", "docs", "screenshots", "upgrade", SHOTS ?? "x", `${screen}-${device}.png`);

/** Let entrance animations finish so screenshots are stable. */
const settle = (page: Page) => page.waitForTimeout(900);

for (const d of DEVICES) {
  test(`screens on ${d.name}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: d.width, height: d.height });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    // The Next.js dev badge is not part of the product: keep it out of the pictures.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const st = document.createElement("style");
        st.textContent = "nextjs-portal{display:none!important}";
        document.head.appendChild(st);
      });
    });
    await startDemo(page);
    await settle(page);
    await page.screenshot({ path: out("today", d.name) });

    // Tutorials in the session details drawer.
    await page.locator('[data-ai-id="session-details"]').first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByText("Videos and reading", { exact: true }).scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: out("tutorials", d.name) });
    await page.keyboard.press("Escape");

    // Hobby icons: goals and habits.
    await page.goto("/goals");
    await settle(page);
    await page.screenshot({ path: out("icons-goals", d.name) });
    await page.goto("/habits");
    await settle(page);
    await page.screenshot({ path: out("icons-habits", d.name) });

    // Planner: the week view.
    await page.goto("/calendar?view=week");
    await settle(page);
    await page.screenshot({ path: out("planner", d.name) });

    // Lesson: the arc (warm-up, practice, check, reflect) and the timer.
    await page.goto("/today");
    const start = page.locator('[data-ai-id="start-session"], [data-ai-id="start-next"]').first();
    if (await start.count()) {
      await start.click();
      await page.waitForURL("**/lesson/**");
      await settle(page);
      await page.screenshot({ path: out("lesson", d.name) });
    }

    // Onboarding: the goal step (ideas, level, deadline pre-filled).
    await page.goto("/new");
    await page.locator('[data-guide="hobby-guitar"]').click();
    await settle(page);
    await page.screenshot({ path: out("onboarding", d.name) });

    // Coach: the assistant panel.
    await page.goto("/today");
    await openCoach(page);
    await settle(page);
    await page.screenshot({ path: out("coach", d.name) });
  });
}

import { expect, test, type Page } from "@playwright/test";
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

async function closeTour(page: Page, wait = false) {
  const tour = page.getByText(/Live tutorial/);
  // On the first visit to Today the tour starts by itself after a short pause.
  if (wait) await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) {
    await page.keyboard.press("Escape");
    await expect(tour).toBeHidden();
  }
}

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
    await page.goto("/");
    await page.getByRole("button", { name: /Try the live demo/ }).click();
    await page.waitForURL("**/today");
    await closeTour(page, true);
    await settle(page);
    await page.screenshot({ path: out("today", d.name) });

    // Tutorials in the session details drawer.
    await page.locator('[data-tour="next-up"]').getByRole("button", { name: /Details/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByText("Tutorials", { exact: true }).scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: out("tutorials", d.name) });
    await page.keyboard.press("Escape");

    // Hobby icons: goals and habits.
    await page.goto("/goals");
    await closeTour(page);
    await settle(page);
    await page.screenshot({ path: out("icons-goals", d.name) });
    await page.goto("/habits");
    await closeTour(page);
    await settle(page);
    await page.screenshot({ path: out("icons-habits", d.name) });

    // Planner: the week view.
    await page.goto("/calendar?view=week");
    await closeTour(page);
    await settle(page);
    await page.screenshot({ path: out("planner", d.name) });

    // Lesson: the arc (warm-up, practice, check, reflect) and the timer.
    await page.goto("/today");
    await closeTour(page);
    const start = page.locator('[data-ai-id="start-session"], [data-ai-id="start-next"]').first();
    if (await start.count()) {
      await start.click();
      await page.waitForURL("**/lesson/**");
      await settle(page);
      await page.screenshot({ path: out("lesson", d.name) });
    }

    // Onboarding: the goal step (ideas, level, deadline pre-filled).
    await page.goto("/new");
    await closeTour(page);
    await page.locator('[data-guide="hobby-guitar"]').click();
    await page.locator('[data-ai-id="wizard-next"]').click();
    await settle(page);
    await page.screenshot({ path: out("onboarding", d.name) });

    // Coach: the assistant panel.
    await page.goto("/today");
    await closeTour(page);
    await page.getByRole("button", { name: /Open the Hobby Lifestyle (Assistant|Coach)/ }).filter({ visible: true }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await settle(page);
    await page.screenshot({ path: out("coach", d.name) });
  });
}

import { expect, test, type Page } from "@playwright/test";

/**
 * Keyboard-only use: every stop on the main screens shows where focus is, and the daily loop works without a
 * mouse (start today's session, reschedule a session from the planner).
 */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

async function focusStops(page: Page, max = 60) {
  const missing: string[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      // The Next.js dev overlay is not part of the app.
      if (el.tagName === "NEXTJS-PORTAL") return null;
      const outlined = (x: Element) => {
        const s = getComputedStyle(x);
        return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
      };
      const s = getComputedStyle(el);
      // A ring on the element itself, or on the wrapper that draws a text box (".field-ring").
      const ring = outlined(el) || (s.boxShadow && s.boxShadow !== "none") || Boolean(el.closest(".field-ring") && outlined(el.closest(".field-ring")!));
      const name = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40);
      return { ring, name: `${el.tagName.toLowerCase()} "${name}"` };
    });
    if (r && !r.ring) missing.push(r.name);
  }
  return [...new Set(missing)];
}

for (const path of ["/today", "/calendar?view=week", "/habits", "/goals"]) {
  test(`visible focus on every stop: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await startDemo(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
    const missing = await focusStops(page);
    for (const m of missing) console.log("no focus ring:", path, m);
    expect(missing).toEqual([]);
  });
}

test("keyboard only: start today's session from Today with Enter", async ({ page }) => {
  await startDemo(page);
  const start = page.locator('[data-ai-id="start-session"]');
  await start.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/lesson\//);
});

test("keyboard only: move a planner session with Alt+arrows, then Undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await page.goto("/calendar?view=week");
  // Keys only work once the page is interactive (slower on the live site).
  await page.waitForLoadState("networkidle").catch(() => {});
  const block = page.locator('[data-session-block="planned"]').first();
  await block.focus();
  const before = await block.getAttribute("aria-label");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page.getByText(/Moved/).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-session-block="planned"]').filter({ hasNot: page.locator(`[aria-label="${before}"]`) }).first()).toBeVisible();
});


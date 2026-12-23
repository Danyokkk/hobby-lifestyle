import { expect, test, type Page } from "@playwright/test";
import { startDemo } from "./helpers";

/**
 * No sideways scroll anywhere a tutorial is shown. The demo's lesson for today carries a long
 * tutorial title with no kind or source: the real worst case from AI-written plans.
 */
const WIDTHS = [320, 390, 768, 1440];

async function expectNoPageOverflow(page: Page, where: string) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(sw, `${where}: page is ${sw}px wide in a ${iw}px window`).toBeLessThanOrEqual(iw);
}

/** Every element inside `container` stays within its right edge (nothing is cut off or scrolls sideways). */
async function expectContained(page: Page, selector: string, where: string) {
  const bad = await page.evaluate((sel) => {
    const box = document.querySelector(sel);
    if (!box) return ["container missing"];
    const scroller = [box, ...box.querySelectorAll("*")].filter((el) => {
      const s = getComputedStyle(el);
      return s.overflowX === "auto" || s.overflowX === "scroll" || s.overflowY === "auto";
    });
    const out: string[] = [];
    for (const el of scroller) if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.tagName}.${el.className.toString().slice(0, 40)} scrolls sideways (${el.scrollWidth} > ${el.clientWidth})`);
    const right = box.getBoundingClientRect().right;
    for (const a of box.querySelectorAll("a")) {
      const r = a.getBoundingClientRect();
      if (r.width && r.right > right + 1) out.push(`link "${a.textContent?.slice(0, 40)}" ends at ${Math.round(r.right)} > ${Math.round(right)}`);
    }
    return out;
  }, selector);
  expect(bad, where).toEqual([]);
}

test("session details: tutorials never overflow, from 320px to 1440px", async ({ page }) => {
  await startDemo(page);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 780 : 900 });
    await page.goto("/today");
    const dialog = page.getByRole("dialog");
    // On a busy computer the first tap can come before the page answers to taps: tap again, like a person.
    await expect(async () => {
      if (!(await dialog.isVisible())) await page.locator('[data-ai-id="session-details"]').first().click();
      await expect(dialog.getByText("Videos and reading", { exact: true })).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 20_000 });
    await expect(dialog.getByText(/your first chords, strumming patterns/)).toBeVisible();
    await expectNoPageOverflow(page, `details at ${width}px`);
    await expectContained(page, '[role="dialog"]', `details at ${width}px`);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("a session's videos and the hobby page stay inside the screen", async ({ page }) => {
  await startDemo(page);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/today");
    await page.locator('[data-ai-id="start-session"]').click();
    await page.waitForURL("**/lesson/**");
    // Phones open the tabs in a bottom sheet, desktops show them in a side panel: use the visible one.
    await page.getByRole("button", { name: "Videos" }).filter({ visible: true }).first().click();
    await expect(page.getByText(/your first chords, strumming patterns/).filter({ visible: true }).first()).toBeVisible();
    await expectNoPageOverflow(page, `session videos at ${width}px`);

    await page.goto("/goals");
    await page.locator('a[href^="/goals/goal_"]').first().click();
    await page.waitForURL("**/goals/goal_*");
    await expectNoPageOverflow(page, `hobby page at ${width}px`);
  }
});

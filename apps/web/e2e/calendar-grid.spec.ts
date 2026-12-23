import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

/** The week view's day header and its grid share one width: every column line meets, scrollbar or not. */
for (const [name, w, h] of [["desktop", 1720, 950], ["phone", 390, 844]] as const) {
  test(`calendar week: header and grid column lines meet (${name})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await startDemo(page);
    await page.goto("/calendar?view=week");
    const scroller = page.locator('[data-ai-id="planner-scroll"]');
    await expect(scroller).toBeVisible();
    const lines = await scroller.evaluate((el) => {
      const [head, grid] = [el.children[0] as HTMLElement, el.children[1] as HTMLElement];
      const xs = (row: HTMLElement) => [...row.children].slice(1).map((c) => Math.round(c.getBoundingClientRect().left));
      return { head: xs(head), grid: xs(grid), scrolls: el.scrollHeight > el.clientHeight };
    });
    expect(lines.scrolls).toBe(true);
    expect(lines.head).toEqual(lines.grid);
    // The header stays on top while the hours scroll.
    await scroller.evaluate((el) => el.scrollTo({ top: 400 }));
    const top = await scroller.evaluate((el) => Math.round((el.children[0] as HTMLElement).getBoundingClientRect().top - el.getBoundingClientRect().top));
    expect(top).toBe(0);
  });
}

test("the week on a phone opens where the evening's session can be seen, above the tab bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startDemo(page);
  await page.goto("/calendar?view=week");
  const place = () =>
    page.evaluate(() => {
      const planned = [...document.querySelectorAll<HTMLElement>('[data-session-block="planned"]')].map((b) => b.getBoundingClientRect());
      if (!planned.length) return null;
      const latest = planned.sort((a, b) => a.top - b.top).at(-1)!;
      const bar = [...document.querySelectorAll("nav")].find((n) => getComputedStyle(n).position === "fixed")!.getBoundingClientRect();
      const header = document.querySelector('[data-ai-id="planner-scroll"]')!.children[0]!.getBoundingClientRect();
      return { belowHeader: latest.top >= header.bottom - 1, aboveBar: latest.bottom <= bar.top + 1 };
    });
  await expect.poll(place).toEqual({ belowHeader: true, aboveBar: true });
});

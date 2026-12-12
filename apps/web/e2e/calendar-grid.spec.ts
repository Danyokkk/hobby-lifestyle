import { expect, test } from "@playwright/test";

/** The week view's day header and its grid share one width: every column line meets, scrollbar or not. */
for (const [name, w, h] of [["desktop", 1720, 950], ["phone", 390, 844]] as const) {
  test(`calendar week: header and grid column lines meet (${name})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await page.getByRole("button", { name: /Try the live demo/ }).first().click();
    await page.waitForURL("**/today");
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

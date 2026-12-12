import { expect, test } from "@playwright/test";

// Real scrollbars (Playwright hides them by default), as on Windows and Linux desktops.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test("switching tabs never shifts the page sideways; neither does opening a dialog", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");

  const scrollbar = await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
  expect(scrollbar, "this browser draws a classic scrollbar").toBeGreaterThan(0);

  const xs: Record<string, number> = {};
  for (const path of ["/today", "/calendar?view=week", "/goals", "/habits", "/stats", "/settings"]) {
    await page.goto(path);
    const h1 = page.locator("main h1").first();
    await h1.waitFor();
    const box = (await page.locator("main").first().boundingBox())!;
    xs[path] = Math.round(box.x + box.width);
  }
  expect(new Set(Object.values(xs)).size, JSON.stringify(xs)).toBe(1);

  // A dialog opens without moving the page behind it.
  await page.goto("/today");
  const before = (await page.locator("main h1").first().boundingBox())!.x;
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  const during = (await page.locator("main h1").first().boundingBox())!.x;
  expect(during).toBe(before);
});

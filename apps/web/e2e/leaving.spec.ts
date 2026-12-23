import { expect, test } from "@playwright/test";

/**
 * A page whose code file is missing reloads itself. Safari also reports files as missing when it cancels them
 * because you are leaving, and a reload then used to put you back on the page you had just left.
 */
const missingFile = () => void Promise.reject(new Error("ChunkLoadError: Failed to load chunk /_next/static/chunks/gone.js"));

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  expect((await page.request.post("/api/demo")).ok()).toBeTruthy();
  await page.goto("/habits");
  await page.waitForLoadState("networkidle");
});

test("a file cancelled by leaving the page does not pull you back", async ({ page }) => {
  await page.route("**/privacy", async (route) => {
    await new Promise((r) => setTimeout(r, 2500)); // a slow connection: the next page takes its time
    await route.continue();
  });
  await page.evaluate(`(${missingFile})(); location.href = "/privacy"`);
  await page.waitForURL("**/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the welcome tour stays closed, even when the next page cuts off the save", async ({ page }) => {
  await page.route("**/today", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await page.goto("/today");
  const tour = page.getByText(/Live tutorial/);
  await expect(tour).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();
  await page.goto("/today");
  await page.waitForTimeout(3000);
  await expect(tour).toBeHidden();
});

test("a file that is really missing still reloads the page, once", async ({ page }) => {
  let loads = 0;
  page.on("load", () => loads++);
  await page.evaluate(missingFile);
  await expect.poll(() => loads, { timeout: 10_000 }).toBe(1);
  await page.waitForLoadState("networkidle");
  await page.evaluate(missingFile);
  await page.waitForTimeout(3000);
  expect(loads).toBe(1);
});

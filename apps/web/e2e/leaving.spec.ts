import { expect, test } from "@playwright/test";
import { answerQuestions } from "./helpers";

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

test("someone in the demo who keeps a plan keeps the demo as it is, and gets a sign-up page", async ({ page }) => {
  await page.goto("/start");
  await answerQuestions(page);
  await page.locator('[data-ai-id="keep-plan"]').click();
  await page.waitForURL(/\/login\?mode=signup/);
  await expect(page.locator('[data-ai-id="kept-plan"]')).toBeVisible();
  // Nothing is added to the demo account behind their back.
  await page.goto("/goals");
  await expect(page.locator('[data-guide="goal-card"]')).toHaveCount(2);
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

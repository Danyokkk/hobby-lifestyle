import { test, expect, devices } from "@playwright/test";

// Safari rejects a request that the next page cuts off ("TypeError: Load failed"). Background saves
// such as "tutorial seen" must catch that instead of surfacing as an unhandled error.
test.skip(!process.env.IPHONE, "Set IPHONE=1 (WebKit must be installed: npx playwright install webkit).");
test.use({ ...devices["iPhone 15"] });

test("closing the tutorial and moving on at once leaves no unhandled error", async ({ page }) => {
  const errs: string[] = [];
  // "…due to access control checks" is how WebKit reports a page fetched ahead of time and cut off: not the app's.
  page.on("pageerror", (e) => !/ due to access control checks\.$/.test(e.message) && errs.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today", { timeout: 60_000 });
  await page.getByText(/Live tutorial/).waitFor({ state: "visible", timeout: 8000 });
  await page.keyboard.press("Escape");
  await page.goto("/calendar?view=week");
  await page.waitForTimeout(2500);
  console.log("pageerrors:", JSON.stringify(errs));
  expect(errs).toEqual([]);
});

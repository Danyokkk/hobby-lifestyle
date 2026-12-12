import { expect, test, type Page } from "@playwright/test";

/** Coach chats are saved as they happen: after a reload the conversation is back; New chat starts fresh. */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}
const panel = (page: Page) => page.getByRole("dialog", { name: /Coach/ });
async function openCoach(page: Page) {
  if (!(await panel(page).isVisible().catch(() => false))) await page.getByRole("button", { name: "Open the Hobby Lifestyle Coach" }).click();
  return panel(page);
}

test("coach chat history survives a reload and a page change; New chat starts fresh", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  const p = await openCoach(page);
  await p.getByRole("textbox", { name: "Message to your coach" }).fill("How long should my guitar sessions be?");
  await p.getByRole("button", { name: "Send" }).click();
  await expect(p.getByText("How long should my guitar sessions be?")).toBeVisible();
  await expect(p.locator("[aria-busy='true']")).toHaveCount(0, { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(1500);

  await page.goto("/habits");
  const again = await openCoach(page);
  await expect(again.getByText("How long should my guitar sessions be?")).toBeVisible({ timeout: 6000 });

  await again.getByRole("button", { name: "New chat" }).click();
  await expect(again.getByText("How long should my guitar sessions be?")).toHaveCount(0);
  await page.reload();
  const fresh = await openCoach(page);
  await page.waitForTimeout(1500);
  await expect(fresh.getByText("How long should my guitar sessions be?")).toHaveCount(0);
});

test("a lesson's coach chat is back after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await page.goto("/lesson/next");
  const input = page.getByPlaceholder(/Ask your coach/);
  await input.fill("help with chords");
  await input.press("Enter");
  await expect(page.getByText(/fingertips just behind the fret|chord/i).last()).toBeVisible();
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByText("help with chords").first()).toBeVisible({ timeout: 6000 });
});

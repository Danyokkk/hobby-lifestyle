import { expect, test } from "@playwright/test";
import { answerQuestions, ask, chooseHobby, startDemo } from "./helpers";

for (const [w, h] of [[375, 667], [393, 852], [430, 932]] as const) {
  test(`calendar sheet sits fully on screen at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await startDemo(page);
    await page.goto("/goals");
    await page.locator('a[href^="/goals/"]').first().click();
    await page.waitForURL(/\/goals\/.+/);
    await page.locator('[data-guide="goal-add-calendar"]').click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(400); // the opening animation
    const box = (await sheet.boundingBox())!;
    expect(box.x, "left edge").toBeGreaterThanOrEqual(0);
    expect(box.y, "top edge").toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, "right edge").toBeLessThanOrEqual(w);
    expect(box.y + box.height, "bottom edge").toBeLessThanOrEqual(h);
    await expect(sheet.getByText("Apple Calendar, Outlook and others")).toBeInViewport();
  });
}

test("the plan is ready: wide text on a phone, the button below it", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 393, height: 852 });
  await startDemo(page);
  await page.goto("/new");
  await answerQuestions(page);
  const title = page.getByRole("heading", { name: "Your plan is ready." });
  await expect(title).toBeVisible({ timeout: 90_000 });
  const t = (await title.boundingBox())!;
  const b = (await page.locator('[data-guide="open-plan"]').boundingBox())!;
  expect(t.width, "title width").toBeGreaterThan(200);
  expect(b.y, "button sits below the text").toBeGreaterThan(t.y + t.height - 1);
  expect(b.width, "button is full width").toBeGreaterThan(300);
});

test("new hobby on a phone: nothing but the question, and its buttons are in reach without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await startDemo(page);
  await page.goto("/new");
  await chooseHobby(page);
  await expect(page.locator('[data-guide="wizard-next"]')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Back" })).toBeInViewport({ ratio: 1 });
  // No tab bar while answering; the cross leads out.
  await expect(page.getByRole("navigation", { name: "Main" }).filter({ visible: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Close" }).click();
  await page.waitForURL("**/goals");
});

test("coach on a phone: when it opens a page, its reply stays readable, with Open chat", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startDemo(page);
  const panel = await ask(page, "Open my habits");
  await page.waitForURL("**/habits");
  await expect(panel).toBeHidden();
  const note = page.locator("[data-sonner-toast]", { hasText: "Opening it now." });
  await expect(note).toContainText("Your coach");
  await note.getByRole("button", { name: "Open chat" }).click();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Opening it now.");
});

import { expect, test, type Page } from "@playwright/test";

/** Patterns adopted from mature planners: quick add in plain words, one link to practise, shortcuts, tiny habits. */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

test("Quick add: plain words become a session, never on top of another, with Undo", async ({ page }) => {
  await startDemo(page);
  await page.goto("/calendar?view=week");
  const line = page.getByRole("textbox", { name: "Add a practice" });
  await line.fill("Guitar tomorrow 7pm 25 min arpeggios");
  await expect(page.getByText(/Tomorrow, 19:00/)).toBeVisible();
  await line.press("Enter");
  await expect(page.getByText(/Added: arpeggios/)).toBeVisible();
  // The same time again: it moves to the next free start and says so.
  await line.fill("Guitar tomorrow 7pm 25 min arpeggios two");
  await line.press("Enter");
  // Check this add's own toast: the demo's history can already hold 19:00, which moves the first one too.
  await expect(page.locator("[data-sonner-toast]", { hasText: "Added: arpeggios two" })).toContainText(/19:00 was taken, so Tomorrow, (19:[1-5]\d|2\d:\d\d)/);
  await page.waitForTimeout(600); // let the toast stack settle
  await page.locator("[data-sonner-toast][data-front=true]").getByRole("button", { name: "Undo" }).click();
});

test("One link to practise: /lesson/next opens the next session; the 10-minute version too", async ({ page }) => {
  await startDemo(page);
  await page.goto("/lesson/next");
  await expect(page).toHaveURL(/\/lesson\/(?!next)[^/?]+$/);
  await page.goto("/lesson/next?quick=10");
  await expect(page).toHaveURL(/\/lesson\/[^/?]+\?quick=10$/);
});

test("Keyboard: Ctrl+K has practise actions, Ctrl+/ lists every shortcut", async ({ page }) => {
  await startDemo(page);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("option", { name: "10 minutes now" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+/");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Pause or resume the timer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("Habits: a tiny idea for your hobby in one tap, with Undo", async ({ page }) => {
  await startDemo(page);
  await page.goto("/habits");
  const ideas = page.locator('[data-ai-id="habit-ideas"] button');
  await expect(ideas.first()).toBeVisible();
  const title = (await ideas.first().innerText()).trim();
  await ideas.first().click();
  await expect(page.getByText(`Added: ${title}`)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator('[data-ai-id="habit-ideas"]')).toContainText(title);
});

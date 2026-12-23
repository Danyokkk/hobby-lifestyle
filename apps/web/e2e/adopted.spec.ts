import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

test("Add a session: plain words fill the form, never on top of another, with Undo", async ({ page }) => {
  await startDemo(page);
  await page.goto("/calendar?view=week");
  const add = async (words: string) => {
    await page.locator('[data-ai-id="add-session"]').click();
    const sheet = page.getByRole("dialog", { name: "Add a session" });
    await sheet.getByLabel("What will you practise?").fill(words);
    await expect(sheet.getByLabel("Time")).toHaveValue("19:00");
    await expect(sheet.getByRole("button", { name: "Guitar" })).toHaveAttribute("aria-pressed", "true");
    await sheet.getByLabel("What will you practise?").press("Enter");
    await expect(sheet).toBeHidden();
  };
  await add("Guitar tomorrow 7pm 25 min arpeggios");
  await expect(page.getByText(/Added: arpeggios/)).toBeVisible();
  // The same time again: it moves to the next free start and says so.
  await add("Guitar tomorrow 7pm 25 min arpeggios two");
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

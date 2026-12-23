import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

test("bell, notifications page, choices in Settings and the sign-in list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);

  // The bell has what needs you now, plus links to everything and to the settings.
  await page.getByRole("button", { name: /^Notifications/ }).first().click();
  const pop = page.locator("[data-radix-popper-content-wrapper]").last();
  await expect(pop.getByText("See all")).toBeVisible();
  await expect(pop.getByText("Notification settings")).toBeVisible();
  await pop.getByText("See all").click();
  await page.waitForURL("**/notifications");
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Unread" })).toBeVisible();

  // The API: stored updates with an unread count, and marking them read.
  const j = (await (await page.request.get("/api/notifications")).json()) as { items: unknown[]; updates: unknown[]; unread: number };
  expect(Array.isArray(j.items) && Array.isArray(j.updates)).toBe(true);
  const read = (await (await page.request.post("/api/notifications", { data: { read: "all" } })).json()) as { unread: number };
  expect(read.unread).toBe(0);

  // Settings: their own sign-ins, and which notifications they get (kept after a reload).
  await page.goto("/settings#signin");
  await expect(page.getByText("Recent sign-ins")).toBeVisible();
  await expect(page.getByText(/account created/)).toBeVisible();
  await page.getByRole("link", { name: "Reminders" }).click();
  const achievements = page.getByRole("switch", { name: "Achievements: In app" });
  await expect(achievements).toBeChecked();
  await achievements.click();
  await expect(achievements).not.toBeChecked();
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByRole("switch", { name: "Achievements: In app" })).not.toBeChecked();
  // Security in the app cannot be turned off.
  await expect(page.getByRole("switch", { name: "Security: In app" })).toBeDisabled();

  // Pages are logged in batches: the endpoint takes a batch and answers with no content.
  const r = await page.request.post("/api/activity", { data: JSON.stringify({ pages: [{ path: "/today", ms: 1200 }] }), headers: { "content-type": "text/plain" } });
  expect(r.status()).toBe(204);
});

test("Settings stay on the group you chose after a change, and Back returns to the one before", async ({ page }) => {
  await startDemo(page);
  await page.goto("/settings");
  await page.getByRole("link", { name: "Privacy" }).click();
  const board = page.getByRole("switch", { name: /leaderboard/i });
  const was = await board.isChecked();
  await board.click();
  await expect(board).toBeChecked({ checked: !was });
  await page.waitForTimeout(1200); // the save, and the page it sends back
  await expect(board).toBeVisible();
  await expect(page).toHaveURL(/#privacy$/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Your name" })).toBeVisible();
});

test("a save that does not get through is put back on screen, and says so", async ({ page }) => {
  await startDemo(page);
  const block = async (on: boolean) => (on ? page.route("**/*", (r) => (r.request().method() === "POST" ? r.abort() : r.fallback())) : page.unroute("**/*"));
  const habit = page.locator('[data-tour="habits"] button[aria-pressed]').first();
  const ticked = (await habit.getAttribute("aria-pressed"))!;
  await block(true);
  await habit.click();
  await expect(page.getByText("Could not save. Try again.")).toBeVisible();
  await expect(habit).toHaveAttribute("aria-pressed", ticked);

  // A privacy choice never looks changed when it is not.
  await block(false);
  await page.goto("/settings#privacy");
  const learn = page.getByRole("switch", { name: "Help the coach learn" });
  const was = await learn.isChecked();
  await block(true);
  await learn.click();
  await expect(page.getByText("Could not save. Try again.")).toBeVisible();
  await expect(learn).toBeChecked({ checked: was });
});

test("people who are not admins do not see Admin in the menu", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await page.locator('[data-guide="user-menu"]').click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Admin" })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByText("Enter the admin password.")).toBeVisible();
});

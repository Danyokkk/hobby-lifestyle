import { expect, test, type Page } from "@playwright/test";

/** The notification system and the sign-in log, as a person sees them. */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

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
  await expect(page.getByRole("tab", { name: "Achievements" })).toBeVisible();

  // The API: stored updates with an unread count, and marking them read.
  const j = (await (await page.request.get("/api/notifications")).json()) as { items: unknown[]; updates: unknown[]; unread: number };
  expect(Array.isArray(j.items) && Array.isArray(j.updates)).toBe(true);
  const read = (await (await page.request.post("/api/notifications", { data: { read: "all" } })).json()) as { unread: number };
  expect(read.unread).toBe(0);

  // Settings: their own sign-ins, and which notifications they get (kept after a reload).
  await page.goto("/settings");
  await expect(page.getByText("Recent sign-ins")).toBeVisible();
  await expect(page.getByText(/account created/)).toBeVisible();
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

test("people who are not admins do not see the Admin tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByText("Enter the admin password.")).toBeVisible();
});

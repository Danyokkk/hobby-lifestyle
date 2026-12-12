import { expect, test, type Page } from "@playwright/test";

/** Phone bugs reported from an iPhone: sheets must sit fully on screen; the plan card must not squeeze its text. */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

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

test("plan-ready card keeps its text wide on a phone, button below", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 393, height: 852 });
  await startDemo(page);
  await page.goto("/new");
  await page.locator('[data-guide="hobby-guitar"]').click();
  await page.locator('[data-ai-id="wizard-next"]').click();
  await page.locator('[data-ai-id="wizard-next"]').click();
  await page.locator('[data-ai-id="wizard-skip"]').click();
  await page.locator('[data-ai-id="build-plan"]').click();
  const title = page.getByText(/Your plan is ready/);
  await expect(title).toBeVisible({ timeout: 90_000 });
  const t = (await title.boundingBox())!;
  const b = (await page.locator('[data-guide="open-plan"]').boundingBox())!;
  expect(t.width, "title width").toBeGreaterThan(200);
  expect(b.y, "button sits below the text").toBeGreaterThan(t.y + t.height - 1);
  expect(b.width, "button is full width").toBeGreaterThan(300);
});

test("new goal on a phone: Back, Skip and Continue float above the tab bar and the coach button", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await startDemo(page);
  await page.goto("/new");
  const next = page.locator('[data-ai-id="wizard-next"]');
  await expect(next).toBeVisible();
  const nav = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Calendar" }) }).last();
  const n = (await next.boundingBox())!;
  const bar = (await nav.boundingBox())!;
  // Reachable without scrolling, and clear of the bar and the coach button that rises above it (about 12 px).
  expect(n.y + n.height).toBeLessThanOrEqual(bar.y - 12);
  expect(n.y).toBeGreaterThan(0);
});

test("coach on a phone: when it opens a page, its reply stays readable, with Open chat", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startDemo(page);
  await page.locator('[data-ai-id="ask-coach"]').click();
  const panel = page.getByRole("dialog", { name: /Coach/ });
  await panel.getByRole("textbox", { name: "Message to your coach" }).fill("Open my habits");
  await panel.getByRole("button", { name: "Send" }).click();
  await page.waitForURL("**/habits");
  await expect(panel).toBeHidden();
  const note = page.locator("[data-sonner-toast]", { hasText: "Your coach" });
  await expect(note).toContainText("Opening it now.");
  await note.getByRole("button", { name: "Open chat" }).click();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Opening it now.");
});

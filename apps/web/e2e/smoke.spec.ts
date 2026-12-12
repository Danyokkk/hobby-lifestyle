import { expect, test } from "@playwright/test";

test("landing page shows the product and the daan1k credit", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("in the free time you really have");
  await expect(page.getByRole("link", { name: /daan1k/i }).first()).toBeVisible();
  // The credit lives in the footer, not above the headline.
  await expect(page.locator("section").first().getByText("Developed by")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Try the live demo/ })).toBeVisible();
});

test("How it works: five steps in rows; the page stays light on a dark device", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const how = page.locator("#how");
  await expect(how.getByRole("listitem")).toHaveCount(5);
  await how.locator("h3", { hasText: "Get your weekly plan." }).scrollIntoViewIfNeeded();
  await expect(how.locator("h3", { hasText: "Get your weekly plan." })).toBeVisible();
  // Light, like a product site, even when the device is dark.
  const bg = await page.locator(".landing-light").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(255, 255, 255)");
  // The closing call to action is a dark card: its headline must be white, not the light page's black ink.
  await expect(page.getByRole("heading", { name: "Your hobby deserves a plan." })).toHaveCSS("color", "rgb(255, 255, 255)");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  for (const step of ["Pick a hobby.", "Tell us your free time.", "Get your weekly plan.", "Practise with your AI coach.", "Track progress."])
    await expect(page.getByRole("heading", { name: step })).toBeVisible();
});

test("demo account: Today, live tutorial, habit, calendar, lesson", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).click();
  await page.waitForURL("**/today");

  // First visit: the live tutorial starts by itself and moves with the arrow keys.
  await expect(page.getByText(/Live tutorial/)).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Your next lesson" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(/Live tutorial/)).toBeHidden();

  // The bell lists what needs you: the demo always has a next lesson.
  await page.locator('[data-tour="notifications"]:visible').first().click();
  await expect(page.getByRole("dialog").getByText(/Next:|at \d\d:\d\d/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  // The demo always has a lesson today.
  await expect(page.locator('[data-tour="next-up"]')).toContainText(/Start today's session \(\d+ min\)/);

  // Ticking a habit flips it at once.
  const habit = page.locator('[data-tour="habits"] button[aria-pressed]').first();
  const before = await habit.getAttribute("aria-pressed");
  await habit.click();
  await expect(habit).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");

  await page.goto("/calendar");
  await expect(page.locator('[data-tour="cal-grid"]')).toBeVisible();

  await page.goto("/today");
  await page.locator('[data-tour="start-lesson"]').click();
  await page.waitForURL("**/lesson/**");
  await expect(page.getByText(/Step 1 of \d+/)).toBeVisible();
});

test("the MCP server asks for a token", async ({ request }) => {
  const r = await request.post("/api/mcp", { data: {} });
  expect(r.status()).toBe(401);
});

test("demo limit reached: the visitor is told why and offered a free account", async ({ page }) => {
  await page.route("**/api/demo", (route) => route.fulfill({ status: 429, contentType: "application/json", body: '{"error":"limit"}' }));
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  const toast = page.locator("[data-sonner-toast]").first();
  await expect(toast).toContainText("Too many demos from this network");
  await toast.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/login\?mode=signup/);
});

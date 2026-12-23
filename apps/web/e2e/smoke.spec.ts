import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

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

test("demo account: Today, habit, plan, session; nothing pops up by itself", async ({ page }) => {
  await startDemo(page);
  await page.waitForTimeout(2500);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // The bell lists what needs you: the demo always has a next session.
  await page.locator('[data-tour="notifications"]:visible').first().click();
  await expect(page.getByRole("dialog").getByText(/Next:|at \d\d:\d\d/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  // The demo always has a session today.
  await expect(page.locator('[data-ai-id="start-session"]')).toHaveText("Start session");

  // Ticking a habit flips it at once.
  const habit = page.locator('[data-tour="habits"] button[aria-pressed]').first();
  const before = await habit.getAttribute("aria-pressed");
  await habit.click();
  await expect(habit).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");

  await page.goto("/calendar");
  await expect(page.locator('[data-tour="cal-grid"]')).toBeVisible();

  await page.goto("/today");
  await page.locator('[data-ai-id="start-session"]').click();
  await page.waitForURL("**/lesson/**");
  await expect(page.getByText(/step 1 of \d+/)).toBeVisible();
});

test("the four places have the same names on a computer and on a phone", async ({ page }) => {
  await startDemo(page);
  for (const [width, height] of [[1280, 860], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
    await expect(nav.getByRole("link")).toHaveText(["Today", "Plan", "Hobbies", "Progress"]);
    for (const [name, path] of [["Plan", "/calendar"], ["Hobbies", "/goals"], ["Progress", "/stats"], ["Today", "/today"]] as const) {
      await nav.getByRole("link", { name }).click();
      await page.waitForURL(`**${path}`);
      await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
      await expect(page.locator("main h1").first()).toBeVisible();
    }
  }
});

test("the tour starts only when asked for, and walks through the four places", async ({ page }) => {
  await startDemo(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Show me around" }).click();
  for (const name of ["Today: what to do now", "Plan: when you practise", "Hobbies: where you are going", "Progress: how it adds up"]) {
    await expect(page.getByRole("dialog", { name })).toBeVisible();
    await page.keyboard.press("ArrowRight");
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the MCP server asks for a token", async ({ request }) => {
  const r = await request.post("/api/mcp", { data: {} });
  expect(r.status()).toBe(401);
});

test("demo limit reached: the visitor is told why and offered their own plan instead", async ({ page }) => {
  await page.route("**/api/demo", (route) => route.fulfill({ status: 429, contentType: "application/json", body: '{"error":"limit"}' }));
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  const toast = page.locator("[data-sonner-toast]").first();
  await expect(toast).toContainText("Too many demos from this network");
  await toast.getByRole("button", { name: "Build my plan" }).click();
  await page.waitForURL("**/start");
});

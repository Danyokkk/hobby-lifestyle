import { expect, test } from "@playwright/test";
import { answerQuestions, finishSession, startDemo } from "./helpers";

/**
 * The product goal, end to end: from "I want to learn guitar" to a planned session in a few taps, one clear
 * action on Today, a ten-minute way out, and a plan that exports to any calendar.
 */
test("Today: one primary action, and a ten-minute version of the same session", async ({ page }) => {
  await startDemo(page);
  const start = page.locator('[data-ai-id="start-session"]');
  await expect(start).toBeVisible();
  await expect(start).toHaveText("Start session");
  await expect(page.locator('[data-tour="next-up"]')).toContainText(/\d\d:\d\d–\d\d:\d\d/);
  // Exactly one accent-coloured primary action in the hero.
  await expect(page.locator('[data-tour="next-up"] [data-ai-id="start-session"]')).toHaveCount(1);

  await page.locator('[data-tour="next-up"] [data-ai-id="ten-minutes"]').click();
  await page.waitForURL(/\/lesson\/.+\?quick=10/);
  await expect(page.getByText("10-minute version")).toBeVisible();
  // The squeezed session keeps its arc.
  await expect(page.getByRole("list", { name: "Session steps" })).toContainText("Warm-up");
  await expect(page.getByRole("list", { name: "Session steps" })).toContainText("Reflect");
});

test("New hobby: three questions that answer themselves, then a real plan", async ({ page }) => {
  test.setTimeout(120_000);
  await startDemo(page);
  const began = Date.now();
  await page.goto("/new");
  await expect(page.getByRole("img", { name: "Step 1 of 3" })).toBeVisible();
  await answerQuestions(page);
  await expect(page.getByRole("heading", { name: "Your plan is ready." })).toBeVisible({ timeout: 90_000 });
  console.log(`time to first plan: ${((Date.now() - began) / 1000).toFixed(1)} s`);
  expect(Date.now() - began, "hobby to plan").toBeLessThan(120_000);
  await page.locator('[data-guide="open-plan"]').click();
  await page.waitForURL(/\/goals\/.+/);
});

test("New hobby: a hobby of your own, a goal in your own words, and Back keeps the answers", async ({ page }) => {
  await startDemo(page);
  await page.goto("/new");
  await page.locator('[data-guide="own-hobby"]').click();
  await page.getByRole("textbox", { name: "Name your hobby" }).fill("Juggling");
  await page.locator('[data-guide="wizard-next"]').click();
  const goal = page.locator('[data-ai-id="goal-target"]');
  await goal.fill("Juggle four balls for a minute");
  await page.locator('[data-guide="wizard-next"]').click();
  await page.locator('[data-guide="per-week-2"]').click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(goal).toHaveValue("Juggle four balls for a minute");
  await page.locator('[data-guide="wizard-next"]').click();
  await expect(page.locator('[data-guide="per-week-2"]')).toHaveAttribute("aria-pressed", "true");
});

test("Plan: free time and an .ics export behind the menu", async ({ page }) => {
  await startDemo(page);
  await page.goto("/calendar?view=week");
  await expect(page.getByText("Drag a session to move it.")).toBeVisible();
  // Rare things live in one menu.
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.locator('[data-guide="export-ics"]')).toHaveAttribute("href", "/api/calendar/ics");
  await expect(page.getByRole("menuitem", { name: "Change your free time" })).toBeVisible();
  await page.keyboard.press("Escape");
  const res = await page.request.get("/api/calendar/ics");
  expect(res.ok()).toBe(true);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  const body = await res.text();
  expect(body).toContain("BEGIN:VCALENDAR");
  expect(body).toContain("BEGIN:VEVENT");
});

test("no sideways scroll on onboarding and the planner at 320px", async ({ page }) => {
  await startDemo(page);
  await page.setViewportSize({ width: 320, height: 720 });
  for (const url of ["/new", "/calendar?view=week", "/calendar?view=agenda"]) {
    await page.goto(url);
    const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(sw, `${url}: ${sw}px in ${iw}px`).toBeLessThanOrEqual(iw);
  }
});

test("Plan: drag a session to another time, then Undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await page.goto("/calendar?view=week");
  const block = page.locator('[data-session-block="planned"]').first();
  await block.scrollIntoViewIfNeeded();
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 8 + 60, { steps: 8 });
  await page.mouse.move(box.x + box.width / 2, box.y + 8 + 113, { steps: 8 });
  await page.mouse.up();
  const toast = page.getByText(/Moved to|overlaps/);
  await expect(toast.first()).toBeVisible();
  const undo = page.getByRole("button", { name: /Undo|Use it/ }).first();
  await expect(undo).toBeVisible();
  await undo.click();
});

test("Session: the timer runs, steps advance, and finishing saves it", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { screenHeld: number };
    w.screenHeld = 0;
    Object.defineProperty(navigator, "wakeLock", {
      value: { request: async () => (w.screenHeld++, { released: false, release: async () => void w.screenHeld-- }) },
    });
  });
  const held = () => page.evaluate(() => (window as unknown as { screenHeld: number }).screenHeld);
  await startDemo(page);
  await page.locator('[data-ai-id="start-session"]').click();
  await page.waitForURL("**/lesson/**");
  const clock = page.locator("text=/^\\d\\d:\\d\\d$/").first();
  const at = await clock.textContent();
  await page.getByRole("button", { name: "Play" }).click();
  await expect.poll(async () => clock.textContent(), { timeout: 5000 }).not.toBe(at);
  expect(await held(), "the screen stays on while the timer runs").toBe(1);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect.poll(held).toBe(0);
  await page.getByRole("button", { name: /Next step/ }).click();
  await expect(page.getByText(/step 2 of/)).toBeVisible();
  // Finishing is offered at the end, not next to "Next step" from the first second.
  await expect(page.locator('[data-ai-id="finish-session"]')).toHaveCount(0);
  await finishSession(page);
  await expect(page.getByText("Session done.")).toBeVisible({ timeout: 10_000 });
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Done for today.");
});

test("Hobbies: archive one, find it under Archived, and bring it back with its plan", async ({ page }) => {
  await startDemo(page);
  await page.goto("/goals");
  const card = page.locator('a[href^="/goals/"]').filter({ hasText: "Running" }).first();
  await card.click();
  await page.waitForURL(/\/goals\/[\w-]+$/);
  await page.locator('[data-guide="goal-more"]').click();
  await page.locator('[data-guide="goal-archive"]').click();
  await expect(page.getByText("Archived. Its sessions left your plan.")).toBeVisible();

  await page.goto("/goals");
  await page.locator("summary", { hasText: "Archived (1)" }).click();
  await page.locator("details").getByRole("link", { name: /Running/ }).click();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(page.getByText("It is back in your plan.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Bring it back" })).toHaveCount(0);
  await page.goto("/goals");
  await expect(page.locator("summary", { hasText: "Archived" })).toHaveCount(0);
  await expect(page.locator('a[href^="/goals/"]').filter({ hasText: "Running" }).first()).toBeVisible();
});

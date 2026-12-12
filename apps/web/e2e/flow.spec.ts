import { expect, test, type Page } from "@playwright/test";

/**
 * The product goal, end to end: from "I want to learn guitar" to a planned session in a few taps, one clear
 * action on Today, a ten-minute way out, and a planner that exports to any calendar.
 */
async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).click();
  await page.waitForURL("**/today");
  await closeTour(page, true);
}

async function closeTour(page: Page, wait = false) {
  const tour = page.getByText(/Live tutorial/);
  if (wait) await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) {
    await page.keyboard.press("Escape");
    await expect(tour).toBeHidden();
  }
}

test("Today: one primary action, and a ten-minute version of the same lesson", async ({ page }) => {
  await startDemo(page);
  const start = page.locator('[data-ai-id="start-session"]');
  await expect(start).toBeVisible();
  await expect(start).toHaveText(/Start today's session \(\d+ min\)/);
  // Exactly one accent-coloured primary action in the hero.
  await expect(page.locator('[data-tour="next-up"] [data-ai-id="start-session"]')).toHaveCount(1);

  await page.locator('[data-tour="next-up"] [data-ai-id="ten-minutes"]').click();
  await page.waitForURL(/\/lesson\/.+\?quick=10/);
  await expect(page.getByText("10-minute version")).toBeVisible();
  // The squeezed lesson keeps its arc.
  await expect(page.getByRole("list", { name: "Lesson steps" })).toContainText("Warm-up");
  await expect(page.getByRole("list", { name: "Lesson steps" })).toContainText("Reflect");
});

test("Onboarding: four short steps with smart defaults, then a real plan", async ({ page }) => {
  test.setTimeout(120_000);
  await startDemo(page);
  const began = Date.now();
  await page.goto("/new");
  await closeTour(page);
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await page.locator('[data-guide="hobby-guitar"]').click();
  await page.locator('[data-ai-id="wizard-next"]').click();
  // The goal is pre-filled with an idea, the level and deadline too: Continue works straight away.
  await expect(page.getByText("Step 2 of 4")).toBeVisible();
  await expect(page.locator('[data-ai-id="goal-target"]')).not.toHaveValue("");
  await page.locator('[data-ai-id="wizard-next"]').click();
  await expect(page.getByText("Step 3 of 4")).toBeVisible();
  await page.locator('[data-ai-id="wizard-skip"]').click();
  await expect(page.getByText("Step 4 of 4")).toBeVisible();
  await page.locator('[data-ai-id="build-plan"]').click();
  await expect(page.getByText(/Your plan is ready/)).toBeVisible({ timeout: 90_000 });
  console.log(`time to first plan: ${((Date.now() - began) / 1000).toFixed(1)} s`);
  expect(Date.now() - began, "hobby to plan").toBeLessThan(120_000);
});

test("Planner: free time, overlap rules and an .ics export", async ({ page }) => {
  await startDemo(page);
  await page.goto("/calendar?view=week");
  await closeTour(page);
  await expect(page.getByText("Drag a session to move it. Overlaps are caught for you.")).toBeVisible();
  const ics = page.locator('[data-ai-id="export-ics"]');
  await expect(ics).toHaveAttribute("href", "/api/calendar/ics");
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
    await closeTour(page);
    const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(sw, `${url}: ${sw}px in ${iw}px`).toBeLessThanOrEqual(iw);
  }
});

test("Planner: drag a session to another time, then Undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  await page.goto("/calendar?view=week");
  await closeTour(page);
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

test("Lesson: the timer runs, steps advance, and finishing saves it", async ({ page }) => {
  await startDemo(page);
  await page.locator('[data-ai-id="start-session"]').click();
  await page.waitForURL("**/lesson/**");
  const clock = page.locator("text=/^\\d\\d:\\d\\d$/").first();
  const at = await clock.textContent();
  await page.getByRole("button", { name: "Play" }).click();
  await expect.poll(async () => clock.textContent(), { timeout: 5000 }).not.toBe(at);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: /Next step/ }).click();
  await expect(page.getByText(/Step 2 of/)).toBeVisible();
  await page.getByRole("button", { name: "Finish lesson" }).click();
  await expect(page.getByText(/XP|Lesson done|Nice/).first()).toBeVisible({ timeout: 10_000 });
});

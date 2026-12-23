import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { answerQuestions, chooseHobby, finishSession, signUp, startDemo } from "./helpers";

// A real (email) account of this test's own: change its password, then delete it for good.

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).last().click();
}

test("change the password, then delete the account and everything in it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = `account-${randomBytes(5).toString("hex")}@example.test`;
  const first = randomBytes(9).toString("hex");
  const second = randomBytes(9).toString("hex");

  await page.goto("/login?mode=signup");
  await page.getByRole("button", { name: /Use email and password/ }).click();
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(first);
  await page.getByRole("button", { name: "Create account with email" }).click();
  // No name yet: it asks, instead of making a public name out of the address.
  await expect(page.getByText("Tell us your name first.")).toBeVisible();
  await page.getByLabel("Your name").fill("Robin Testperson");
  await page.getByRole("button", { name: "Create account with email" }).click();
  await page.waitForURL("**/new**", { timeout: 30_000 });

  await page.goto("/settings#signin");
  await page.getByRole("button", { name: "Change password" }).click();
  await page.getByLabel("Current password").fill("not-the-password");
  await page.getByLabel(/New password/).fill(second);
  await page.getByRole("button", { name: "Save the new password" }).click();
  await expect(page.getByText("The current password is not right.")).toBeVisible();
  await page.getByLabel("Current password").fill(first);
  await page.getByRole("button", { name: "Save the new password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();

  // The new password works on another device, the old one does not.
  const other = await (await browser.newContext()).newPage();
  await signIn(other, email, first);
  await expect(other.getByText("That email and password do not match.")).toBeVisible();
  await signIn(other, email, second);
  await other.waitForURL(/\/(today|new)/, { timeout: 30_000 });

  await page.getByRole("link", { name: "Privacy" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("This cannot be undone.")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Delete for good" })).toBeDisabled();
  await sheet.getByLabel("Your password").fill(first);
  await sheet.getByRole("button", { name: "Delete for good" }).click();
  await expect(sheet.getByText("That password is not right.")).toBeVisible();
  await sheet.getByLabel("Your password").fill(second);
  await sheet.getByRole("button", { name: "Delete for good" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login/);

  const gone = await (await browser.newContext()).newPage();
  await gone.waitForTimeout(10_000); // the sign-in limit: 3 tries in 10 seconds
  await signIn(gone, email, second);
  await expect(gone.getByText("That email and password do not match.")).toBeVisible();
});

test("a demo has no account to delete, and other people appear by first name only", async ({ page }) => {
  await page.goto("/");
  expect((await page.request.post("/api/demo")).ok()).toBeTruthy();
  await page.goto("/settings#privacy");
  await expect(page.getByRole("heading", { name: "What you share" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete my account" })).toHaveCount(0);
  await page.goto("/community");
  await expect(page.getByText("(you)")).toBeVisible();
  // Never a photo of someone else, or a full surname ("Robin T." at most).
  await expect(page.locator("main img")).toHaveCount(0);
  const names = await page.locator("main .card .truncate").allInnerTexts();
  for (const n of names) expect(n).toMatch(/^\S+( \p{Lu}\.)?$/u);
});

test("signing in explains what to do when the email already has a password", async ({ page }) => {
  await page.goto("/login?error=google&error=account_not_linked");
  await expect(page.getByText(/already has an account with a password/)).toBeVisible();
});

test("public pages: safety headers, search files and a share picture", async ({ page, request }) => {
  const res = await request.get("/login");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(res.headers()["strict-transport-security"]).toContain("max-age=");
  expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: https://hobby.daan1k.xyz/sitemap.xml");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("<loc>https://hobby.daan1k.xyz</loc>");
  expect((await request.get("/ping")).headers()["x-build"]).toBeTruthy();
  await page.goto("/");
  const image = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  const picture = await request.get(new URL(image!).pathname);
  expect(picture.headers()["content-type"]).toContain("image/png");
});

test.describe("on a small phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("the whole week of free time is on screen, and the button stays in its bar", async ({ page }) => {
    await page.goto("/start");
    await chooseHobby(page);
    await page.locator('[data-guide="wizard-next"]').click();
    const cells = page.locator('[data-guide="free-grid"] button');
    await expect(cells).toHaveCount(21);
    await expect
      .poll(() => cells.evaluateAll((all) => all.every((c) => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth && r.width >= 24; })))
      .toBe(true);
    const build = page.locator('[data-guide="build-plan"]');
    await expect(build).toBeInViewport();
    expect(await build.evaluate((b) => b.getBoundingClientRect().right <= b.closest(".sticky")!.getBoundingClientRect().right)).toBe(true);
  });
});

test("progress shows the real numbers before any script has run", async ({ page, request, baseURL }) => {
  await page.goto("/");
  expect((await page.request.post("/api/demo")).ok()).toBeTruthy();
  const cookie = (await page.context().cookies(baseURL)).map((c) => `${c.name}=${c.value}`).join("; ");
  const html = (await (await request.get("/stats", { headers: { cookie } })).text()).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--.*?-->/g, "");
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  expect(text).toMatch(/You have practised [1-9]\d* (h|min)/);
  expect(text).toMatch(/[1-9]\d* sessions done, [1-9]\d*% of what you planned/);
});

test("the 10-minute version of a session counts as 10 minutes", async ({ page }) => {
  await startDemo(page);
  const minutes = async () => {
    await page.goto("/stats");
    const now = await page.getByRole("heading", { level: 1 }).innerText();
    return Number(now.match(/(\d+)\s*h/)?.[1] ?? 0) * 60 + Number(now.match(/(\d+)\s*min/)?.[1] ?? 0);
  };
  const before = await minutes();
  await page.goto("/lesson/next?quick=10");
  await finishSession(page);
  await expect(page.getByText("Session done.")).toBeVisible();
  expect(await minutes()).toBe(before + 10);
});

test("a visitor sees a real first week, then keeps it with a new account", async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));

  await page.goto("/");
  await page.getByRole("link", { name: "Start free" }).first().click();
  await page.waitForURL("**/start");
  await answerQuestions(page);
  // Their own week, with days and times, before any account.
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your first week of guitar.");
  const week = page.locator("ol.stage > li");
  await expect(week).toHaveCount(3);
  await expect(week.first()).toContainText(/\d\d:\d\d–\d\d:\d\d/);
  const firstTitle = (await week.first().locator("span.block").nth(1).innerText()).trim();

  await page.locator('[data-ai-id="keep-plan"]').click();
  await page.waitForURL(/\/login\?mode=signup/);
  await expect(page.getByRole("heading", { name: "Keep your plan" })).toBeVisible();
  await expect(page.locator('[data-ai-id="kept-plan"]')).toContainText("Guitar, 3 × 25 min a week");
  await signUp(page);

  // The plan is built by itself: nobody answers the same questions twice.
  await page.waitForURL("**/new**", { timeout: 30_000 });
  const open = page.locator('[data-guide="open-plan"]');
  await expect(open).toBeVisible({ timeout: 90_000 });
  // The page refreshes itself behind this (time zone, saved plan): the plan stays on screen, the questions do not return.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(2000);
  await open.click();
  await page.waitForURL("**/today");
  await expect(page.locator('[data-tour="next-up"]')).toContainText(firstTitle);
  await expect(page.locator('[data-tour="first-steps"]')).toBeVisible();
  await page.goto("/goals");
  await expect(page.locator('[data-guide="goal-card"]')).toHaveCount(1);
  // The kept answers are used once: the next visit to the questions starts empty.
  await page.goto("/new");
  await expect(page.locator('[data-guide="hobby-guitar"]')).toBeVisible();
  expect(problems).toEqual([]);
});

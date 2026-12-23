import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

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

  await page.goto("/settings");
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
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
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
  test("the whole week of free time is on screen, and Continue stays in its bar", async ({ page }) => {
    await page.goto("/");
    expect((await page.request.post("/api/demo")).ok()).toBeTruthy();
    await page.goto("/new");
    await page.keyboard.press("Escape");
    await page.locator('[data-guide="hobby-guitar"]').click();
    for (const step of [2, 3]) {
      await page.locator('[data-ai-id="wizard-next"]').click();
      await expect(page.getByText(`Step ${step} of 4`)).toBeVisible();
    }
    const cells = page.locator('[data-guide="free-grid"] button');
    await expect(cells).toHaveCount(21);
    const next = page.locator('[data-ai-id="wizard-next"]');
    await expect
      .poll(() => cells.evaluateAll((all) => all.every((c) => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth && r.width >= 24; })))
      .toBe(true);
    expect(await next.evaluate((b) => b.getBoundingClientRect().right <= b.closest(".sticky")!.getBoundingClientRect().right)).toBe(true);
  });
});

test("statistics show the real numbers before any script has run", async ({ page, request, baseURL }) => {
  expect((await page.request.post("/api/demo")).ok()).toBeTruthy();
  const cookie = (await page.context().cookies(baseURL)).map((c) => `${c.name}=${c.value}`).join("; ");
  const html = (await (await request.get("/stats", { headers: { cookie } })).text()).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--.*?-->/g, "");
  const tile = (name: string) => html.match(new RegExp(`>${name}</div>.*?class="tabular">(\\d+)`))?.[1];
  for (const name of ["Practised", "Sessions done", "Total XP"]) expect(Number(tile(name)), name).toBeGreaterThan(0);
});

test("the 10-minute version of a lesson counts as 10 minutes", async ({ page }) => {
  await page.goto("/");
  expect((await page.request.post("/api/demo")).ok()).toBeTruthy();
  const minutes = async () => {
    await page.goto("/stats");
    const now = await page.getByText("Practised", { exact: true }).locator("..").innerText();
    return Number(now.match(/(\d+)\s*h/)?.[1] ?? 0) * 60 + Number(now.match(/(\d+)\s*min/)?.[1] ?? 0);
  };
  const before = await minutes();
  await page.goto("/lesson/next?quick=10");
  await page.getByRole("button", { name: /Finish lesson/ }).click();
  await expect(page.getByText("Lesson done!")).toBeVisible();
  expect(await minutes()).toBe(before + 10);
});

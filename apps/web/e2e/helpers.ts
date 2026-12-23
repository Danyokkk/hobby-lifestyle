import { randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";

/** The one-tap demo account, from the home page to Today. */
export async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today", { timeout: 60_000 });
}

/** The coach's panel, opened with the one coach button (top bar on a computer, middle of the bar on a phone). */
export async function openCoach(page: Page) {
  const panel = page.getByRole("dialog", { name: /Coach/ });
  if (!(await panel.isVisible().catch(() => false))) await page.locator('[data-tour="assistant"]').filter({ visible: true }).first().click();
  await expect(panel).toBeVisible();
  return panel;
}

export async function ask(page: Page, text: string) {
  const panel = await openCoach(page);
  await panel.getByRole("textbox", { name: "Message to your coach" }).fill(text);
  await panel.getByRole("button", { name: "Send" }).click();
  return panel;
}

/** The first question: a tap on a hobby moves on by itself, with a goal already filled in. */
export async function chooseHobby(page: Page, hobby = "guitar") {
  await page.locator(`[data-guide="hobby-${hobby}"]`).click();
  await expect(page.locator('[data-ai-id="goal-target"]')).not.toHaveValue("");
}

/** The three questions, with the answers they come with. Starts on the first question, ends when the plan is asked for. */
export async function answerQuestions(page: Page, hobby = "guitar") {
  await chooseHobby(page, hobby);
  await page.locator('[data-guide="wizard-next"]').click();
  await expect(page.locator('[data-guide="free-grid"]')).toBeVisible();
  await page.locator('[data-guide="build-plan"]').click();
}

/** A new e-mail account, on the sign-up form that is open. Returns what it signed up with. */
export async function signUp(page: Page, name = "Robin Testperson") {
  const email = `e2e-${randomBytes(6).toString("hex")}@example.test`;
  const password = randomBytes(9).toString("hex");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: /Use email and password/ }).click();
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Create account with email" }).click();
  return { email, password };
}

/** On the session screen: skip ahead to the last step and finish. */
export async function finishSession(page: Page) {
  const next = page.getByRole("button", { name: "Next step" });
  const finish = page.locator('[data-ai-id="finish-session"]').filter({ hasText: "Finish session" });
  for (let i = 0; i < 12 && !(await finish.isVisible()); i++) await next.click();
  await finish.click();
}

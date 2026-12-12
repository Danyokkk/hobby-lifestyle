import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The quality bar on every main screen, at phone and desktop width: no serious or critical accessibility
 * problems (WCAG 2.1 AA, contrast included), no console errors or warnings, no failed requests, and no
 * sideways scrolling.
 */
const PUBLIC = ["/", "/login", "/privacy"];
const APP = ["/today", "/calendar?view=week", "/calendar?view=month", "/goals", "/habits", "/stats", "/community", "/connections", "/settings", "/new", "/lesson/next"];

type Problem = { page: string; kind: string; detail: string };

function watch(page: Page, problems: Problem[]) {
  page.on("console", (m) => {
    if (m.type() !== "error" && m.type() !== "warning") return;
    const text = m.text();
    // Dev-only noise from React/Next tooling, not from the app.
    if (/Download the React DevTools|\[Fast Refresh\]|\[HMR\]/.test(text)) return;
    problems.push({ page: page.url(), kind: `console.${m.type()}`, detail: text.slice(0, 200) });
  });
  page.on("requestfailed", (r) => {
    const err = r.failure()?.errorText ?? "";
    // Navigations cancel in-flight prefetches and streams; that is not a failure.
    if (/ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i.test(err)) return;
    problems.push({ page: page.url(), kind: "request", detail: `${r.method()} ${r.url()} ${err}` });
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("/_next/webpack-hmr")) problems.push({ page: page.url(), kind: "http", detail: `${r.status()} ${r.url()}` });
  });
}

async function check(page: Page, path: string, problems: Problem[], width: number) {
  await page.goto(path);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) problems.push({ page: path, kind: "overflow", detail: `${overflow}px at ${width}` });
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude("nextjs-portal").analyze();
  for (const v of axe.violations.filter((x) => x.impact === "serious" || x.impact === "critical"))
    problems.push({ page: path, kind: `axe.${v.impact}`, detail: `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}` });
}

for (const [name, width, height] of [["phone", 390, 844], ["desktop", 1440, 900]] as const) {
  test(`quality bar (${name})`, async ({ page }) => {
    test.setTimeout(240_000);
    const problems: Problem[] = [];
    watch(page, problems);
    await page.setViewportSize({ width, height });
    for (const path of PUBLIC) await check(page, path, problems, width);
    await page.goto("/");
    await page.getByRole("button", { name: /Try the live demo/ }).click();
    await page.waitForURL("**/today");
    const tour = page.getByText(/Live tutorial/);
    await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
    if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
    for (const path of APP) await check(page, path, problems, width);
    for (const p of problems) console.log(`${p.kind}\t${p.page}\t${p.detail}`);
    expect(problems).toEqual([]);
  });
}

test("no sideways scrolling at 320 and 768", async ({ page }) => {
  test.setTimeout(240_000);
  const problems: Problem[] = [];
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).click();
  await page.waitForURL("**/today");
  await page.keyboard.press("Escape");
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of [...APP, "/"]) {
      await page.goto(path);
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) problems.push({ page: path, kind: "overflow", detail: `${overflow}px at ${width}` });
    }
  }
  for (const p of problems) console.log(`${p.kind}\t${p.page}\t${p.detail}`);
  expect(problems).toEqual([]);
});

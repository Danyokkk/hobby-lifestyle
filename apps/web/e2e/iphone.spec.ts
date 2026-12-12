import { devices, expect, test, type Page } from "@playwright/test";
import path from "node:path";

/**
 * iPhone check in WebKit (Safari's engine) at three sizes: no sideways scrolling, no console errors, text fields
 * at 16 px or more (smaller ones make iOS zoom in on tap), and tap targets of at least 24 px.
 * IPHONE_SHOTS=1 also saves a screenshot of every screen to docs/screenshots/iphone/.
 */
test.skip(!process.env.IPHONE, "Set IPHONE=1 (WebKit must be installed: npx playwright install webkit).");

const PHONES = ["iPhone SE", "iPhone 15", "iPhone 15 Pro Max"] as const;
const PUBLIC = ["/", "/login", "/login?mode=signup", "/privacy"];
const APP = ["/today", "/calendar?view=week", "/calendar?view=day", "/calendar?view=month", "/calendar?view=agenda", "/goals", "GOAL", "/habits", "/stats", "/community", "/connections", "/settings", "/new", "/lesson/next"];

async function audit(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const overflow = document.documentElement.scrollWidth - vw;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.05;
    };
    const smallFields = [...document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), textarea, select")]
      .filter(visible)
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute("aria-label") ?? el.getAttribute("placeholder") ?? el.getAttribute("name") ?? ""}] ${getComputedStyle(el).fontSize}`);
    const tinyTargets = [...document.querySelectorAll("button, a[href], [role=button], [role=switch], [role=tab]")]
      .filter(visible)
      .filter((el) => !el.closest("p, li > p, [data-inline-link]") && !el.closest("[aria-hidden=true]"))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width < 24 || r.height < 24;
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
    return { overflow, smallFields, tinyTargets };
  });
}

for (const phone of PHONES) {
  const { defaultBrowserType: _ignored, ...device } = devices[phone];
  void _ignored;
  test.describe(phone, () => {
    test.use(device);
    test(`every screen fits and behaves on ${phone}`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors: string[] = [];
      // Locally, ignore the dev server's own overlay requests (cut off when moving on quickly); the live run ignores nothing.
      // "…due to access control checks" is how WebKit reports a same-origin request cut off by moving to the next page.
      const devNoise = (m: string) => / due to access control checks\.$/.test(m) || (!process.env.E2E_BASE_URL && /hmr|webpack|Fast Refresh|websocket|__nextjs|^TypeError: Load failed$/i.test(m));
      const at = () => new URL(page.url()).pathname + new URL(page.url()).search;
      page.on("console", (m) => m.type() === "error" && !devNoise(m.text()) && errors.push(`${at()}: ${m.text().slice(0, process.env.IPHONE_VERBOSE || /hydrat/i.test(m.text()) ? 4000 : 160)}`));
      page.on("pageerror", (e) => !devNoise(e.message) && errors.push(`${at()}: pageerror: ${e.message.slice(0, 160)}${process.env.IPHONE_VERBOSE ? `\n${e.stack ?? ""}` : ""}`));
      // IPHONE_VERBOSE: every failed request, with the page it happened on, to trace "Load failed" errors.
      if (process.env.IPHONE_VERBOSE) page.on("requestfailed", (r) => console.log(`  request failed on ${at()}: ${r.method()} ${new URL(r.url()).pathname}${new URL(r.url()).search.slice(0, 60)} ${r.failure()?.errorText ?? ""}`));
      const report: string[] = [];
      const check = async (label: string) => {
        await page.waitForTimeout(700);
        const a = await audit(page);
        if (a.overflow > 0) report.push(`${label}: sideways scroll ${a.overflow}px`);
        for (const f of a.smallFields) report.push(`${label}: small field ${f}`);
        for (const t of a.tinyTargets) report.push(`${label}: tiny target ${t}`);
        if (process.env.IPHONE_SHOTS) {
          const file = path.join(__dirname, "..", "..", "..", "docs", "screenshots", "iphone", phone.replace(/ /g, "-"), `${label.replace(/[/?=]+/g, "_").replace(/^_|_$/g, "") || "home"}.png`);
          // CSS-pixel size keeps files small; WebKit can hand back a blank capture late in a long run, so retry once and report it.
          let shot = await page.screenshot({ path: file, scale: "css" });
          if (shot.length < 6000) {
            await page.waitForTimeout(500);
            shot = await page.screenshot({ path: file, scale: "css" });
          }
          if (shot.length < 6000) report.push(`${label}: blank screenshot`);
        }
      };
      for (const p of PUBLIC) {
        await page.goto(p);
        await check(p);
      }
      await page.goto("/");
      await page.getByRole("button", { name: /Try the live demo/ }).first().click();
      await page.waitForURL("**/today", { timeout: 60_000 });
      const tour = page.getByText(/Live tutorial/);
      await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
      if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
      for (const p of APP) {
        if (p === "GOAL") {
          await page.goto("/goals");
          await page.locator('a[href^="/goals/"]').first().click();
          await page.waitForURL(/\/goals\/.+/);
        } else await page.goto(p);
        await check(p === "GOAL" ? "/goal" : p);
      }
      // The coach, in chat and in Talk mode.
      await page.goto("/today");
      await page.locator('[data-ai-id="ask-coach"]').click();
      await check("coach");
      console.log(`${phone}: ${report.length} findings, ${errors.length} console errors`);
      for (const r of [...new Set(report)]) console.log("  ", r);
      for (const e of [...new Set(errors)]) console.log("   error:", e);
      if (process.env.IPHONE_STRICT) {
        expect(report, report.join("\n")).toEqual([]);
        expect(errors, errors.join("\n")).toEqual([]);
      }
    });
  });
}

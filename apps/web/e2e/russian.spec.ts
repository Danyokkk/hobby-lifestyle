import { expect, test, type Page } from "@playwright/test";
import { chooseHobby } from "./helpers";

/** The pages people see before they have an account, in Russian: picked from the browser, or by hand. */

// Names and signs that are the same in both languages.
const SAME = /Hobby Lifestyle|TickTick|Voiset|Google|ChatGPT|Claude|Gemini|Cursor|OpenClaw|MCP|CLI|API|Premium|Face ID|Touch ID|XP|daan1k(\.xyz)?|hobby\.daan1k\.xyz\/today|English|G–C–D|EN\b|alt\+T/g;

/** Every text a person can read or hear on the page that still has an English word in it. */
async function englishLeft(page: Page) {
  const texts = await page.evaluate(() => {
    const out: string[] = [document.title];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (el && !el.closest("script,style,noscript,next-route-announcer")) out.push(walk.currentNode.textContent ?? "");
    }
    for (const el of document.body.querySelectorAll("[aria-label],[placeholder],[title],[alt]"))
      for (const a of ["aria-label", "placeholder", "title", "alt"]) out.push(el.getAttribute(a) ?? "");
    return out;
  });
  return [...new Set(texts.map((s) => s.trim()).filter((s) => /[a-z]{2,}/i.test(s.replace(SAME, ""))))];
}

async function fits(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function toApp(page: Page) {
  await page.waitForURL(/\/today/, { timeout: 30_000 });
}

test.describe("a browser in Russian", () => {
  test.use({ locale: "ru-RU" });

  test("the home page is Russian from the first byte, with no English left, and fits every screen", async ({ page, request }) => {
    const html = await (await request.get("/", { headers: { "accept-language": "ru-RU,ru;q=0.9" } })).text();
    expect(html).toContain("в своё свободное время.");
    expect(html).toContain("<title>Hobby Lifestyle: любое хобби с ИИ-тренером</title>");

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Освойте");
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    expect(await englishLeft(page)).toEqual([]);
    // Both languages, by the switch: the top bar's last button is whole and on one line at every width.
    for (const [start, other] of [["Начать", /English/], ["Start free", /Русский/]] as const) {
      for (const width of [320, 375, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await fits(page), `${width}px`).toBeLessThanOrEqual(0);
        const box = (await page.getByRole("banner").getByRole("link", { name: start }).boundingBox())!;
        expect(box.x + box.width, `${start} at ${width}px is inside the screen`).toBeLessThanOrEqual(width - 8);
        expect(box.height, `${start} at ${width}px is one line`).toBeLessThanOrEqual(48);
      }
      await page.getByRole("banner").getByRole("button", { name: other }).click();
    }
  });

  test("the sign-in page is Russian, with its problems too", async ({ page }) => {
    for (const path of ["/login", "/login?mode=signup", "/login?error=google"]) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: "Создать аккаунт", exact: true }).or(page.getByRole("radio", { name: "Создать аккаунт" })).or(page.getByRole("tab", { name: "Создать аккаунт" })).first()).toBeVisible();
      expect(await englishLeft(page), path).toEqual([]);
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 700 });
        expect(await fits(page), `${path} ${width}px`).toBeLessThanOrEqual(0);
      }
    }
    await page.goto("/login");
    await page.getByLabel("Почта").fill("nobody@example.com");
    await page.getByLabel("Пароль").fill("not-the-password");
    await page.locator("form").getByRole("button", { name: "Войти" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Почта и пароль не подходят" })).toBeVisible();
  });

  test("the demo opens in Russian, sessions included", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Попробовать демо" }).click();
    await toApp(page);
    for (const place of ["Сегодня", "План", "Хобби", "Прогресс"]) await expect(page.getByRole("navigation").getByRole("link", { name: place }).filter({ visible: true })).toBeVisible();
    await page.goto("/goals");
    await expect(page.getByText("Сыграть 5 песен у костра").first()).toBeVisible();
    await expect(page.getByText("Пробежать 5 км без остановки").first()).toBeVisible();
    await expect(page.getByText(/Play 5 songs|Run 5 km/)).toHaveCount(0);
  });

  test("the first week is Russian before the account, and so is the plan that is kept", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/start");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Чему вы хотите научиться?");
    expect(await englishLeft(page)).toEqual([]);
    await chooseHobby(page);
    expect(await englishLeft(page)).toEqual([]);
    await page.locator('[data-guide="wizard-next"]').click();
    await expect(page.locator('[data-guide="free-grid"]')).toBeVisible();
    expect(await englishLeft(page)).toEqual([]);
    await page.locator('[data-guide="build-plan"]').click();
    await expect(page.locator('[data-ai-id="keep-plan"]')).toBeEnabled();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ваша первая неделя: гитара.");
    expect(await englishLeft(page)).toEqual([]);
    await page.locator('[data-ai-id="keep-plan"]').click();
    await page.waitForURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Сохраните свой план" })).toBeVisible();
    expect(await englishLeft(page)).toEqual([]);
  });

  test("every screen of the app is Russian, on a phone too", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/");
    await page.getByRole("button", { name: "Попробовать демо" }).click();
    await toApp(page);
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/today", "/calendar?view=week", "/calendar?view=agenda", "/goals", "/habits", "/stats", "/community", "/settings#you", "/settings#time", "/settings#notifications", "/settings#privacy", "/notifications", "/new", "/lesson/next"]) {
        if (path.includes("#")) await page.goto("about:blank");
        await page.goto(path);
        await page.waitForTimeout(700);
        const left = (await englishLeft(page)).filter((s) => !/@demo\.hobby\.local$/.test(s) && !/JustinGuitar|youtube|\.com\b/i.test(s));
        expect(left, `${path} at ${width}px`).toEqual([]);
        expect(await fits(page), `${path} at ${width}px`).toBeLessThanOrEqual(0);
      }
    }
  });

  test("a new account starts in Russian", async ({ page }) => {
    await page.goto("/login?mode=signup");
    await page.getByLabel("Ваше имя").fill("Проверка");
    await page.getByRole("button", { name: "Использовать почту и пароль" }).click();
    await page.getByLabel("Почта").fill(`ru-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`);
    await page.getByLabel("Пароль").fill(`pw-${Math.random().toString(36).slice(2)}-Aa1`);
    await page.getByRole("button", { name: "Создать аккаунт с почтой" }).click();
    await page.waitForURL(/\/new/, { timeout: 30_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await page.goto("/settings");
    await expect(page.getByText("Настройки").first()).toBeVisible();
  });
});

test("the switch changes the page at once, keeps what was typed, and is remembered", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Learn");
  await page.getByRole("banner").getByRole("button", { name: /Русский/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Освойте");
  await expect(page).toHaveTitle(/любое хобби/);

  // The next page, reached by a link, is in the same language.
  await page.getByRole("banner").getByRole("link", { name: "Войти" }).click();
  await page.waitForURL(/\/login/);
  await expect(page.getByRole("heading", { name: "С возвращением" })).toBeVisible();

  // An AI app's sign-in address is signed: the switch must not touch it. And nobody types their address twice.
  await page.goto("/login?client_id=test&state=a%20b&sig=x%2By");
  await page.getByLabel("Почта").fill("someone@example.com");
  await page.getByRole("button", { name: /English/ }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("someone@example.com");
  expect(page.url()).toContain("/login?client_id=test&state=a%20b&sig=x%2By");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("a Russian link is Russian for everyone, and the switch still works on it", async ({ page, request }) => {
  const html = await (await request.get("/?lang=ru")).text();
  expect(html).toMatch(/<meta property="og:title" content="Hobby Lifestyle: любое хобби с ИИ-тренером"/);
  expect(html).toMatch(/<meta property="og:image" content="[^"]*\/share\.png"/);
  expect(html).toMatch(/<link rel="canonical" href="[^"]*\/\?lang=ru"/);
  const plain = await (await request.get("/")).text();
  expect(plain).toMatch(/<link rel="alternate" hrefLang="ru" href="[^"]*\/\?lang=ru"/i);
  expect(plain).toContain("in the free time you really have.");

  await page.goto("/?lang=ru");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Освойте");
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "С возвращением" })).toBeVisible();
  await page.goto("/?lang=ru");
  await page.getByRole("banner").getByRole("button", { name: /English/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Learn");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Learn");
});

test("a wrong address is explained in the visitor's language", async ({ browser, baseURL }) => {
  for (const [locale, title, button] of [["ru-RU", "Такой страницы нет", "Открыть «Сегодня»"], ["en-US", "This page does not exist", "Go to Today"]] as const) {
    const context = await browser.newContext({ locale, baseURL, viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    const res = await page.goto("/no-such-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByRole("link", { name: button })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await context.close();
  }
});

test("the headline keeps its height while its hobby changes, so the page below stays still", async ({ browser, baseURL }) => {
  test.setTimeout(120_000); // five pages at once, sixteen seconds of watching each
  const cases = [
    { locale: "ru-RU", width: 320 },
    { locale: "ru-RU", width: 375 },
    { locale: "ru-RU", width: 1440 },
    { locale: "en-US", width: 320 },
    { locale: "en-US", width: 375 },
  ];
  const seen = await Promise.all(
    cases.map(async ({ locale, width }) => {
      const context = await browser.newContext({ locale, baseURL, viewport: { width, height: 800 } });
      const page = await context.newPage();
      await page.goto("/");
      const heights = await page.evaluate(async () => {
        const found = new Set<number>();
        const end = performance.now() + 16_500; // eight words, 1.9 seconds each
        while (performance.now() < end) {
          found.add(Math.round(document.querySelector("h1")!.getBoundingClientRect().height));
          await new Promise((r) => setTimeout(r, 120));
        }
        return [...found];
      });
      await context.close();
      return `${locale} ${width}px: ${heights.join(", ")}`;
    }),
  );
  expect(seen.filter((x) => x.split(":")[1]!.includes(","))).toEqual([]);
});

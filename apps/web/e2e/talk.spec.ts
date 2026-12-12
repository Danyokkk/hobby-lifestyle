import { expect, test, type Page } from "@playwright/test";

/**
 * Talk mode: a spoken conversation with the coach. Headless browsers have no microphone or voices, so speech
 * recognition and speech synthesis are replaced by fakes that record what the page asked them to do.
 */
async function fakeVoice(page: Page, said: string) {
  await page.addInitScript((phrase) => {
    const w = window as unknown as Record<string, unknown>;
    const log: string[] = [];
    w.__voice = log;
    // Browser-only recognition path: no MediaRecorder, a fake recogniser that "hears" the phrase.
    delete (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
    class FakeRecognition {
      lang = "en-US";
      interimResults = false;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        log.push("listen");
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: phrase }]] });
          setTimeout(() => this.onend?.(), 50);
        }, 300);
      }
      stop() {
        log.push("stop");
        this.onend?.();
      }
      abort() {
        this.stop();
      }
    }
    w.webkitSpeechRecognition = FakeRecognition;
    w.SpeechRecognition = FakeRecognition;
    const synth = {
      speaking: false,
      speak(u: { text: string; onend?: () => void }) {
        if (!u.text.trim()) return;
        log.push("speak:" + u.text.slice(0, 40));
        setTimeout(() => u.onend?.(), 400);
      },
      cancel() {
        log.push("cancel");
      },
      getVoices: () => [],
    };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  }, said);
}

async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

for (const [device, w, h] of [["iPhone", 393, 852], ["desktop", 1440, 900]] as const) {
  test(`Talk mode on ${device}: listens, answers out loud, listens again, ends`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await fakeVoice(page, "What should I focus on today?");
    await startDemo(page);
    // A visible Talk button on Today.
    await page.locator('[data-ai-id="talk-coach"]').click();
    const panel = page.locator("[data-coach-panel]");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("status")).toBeVisible();
    // It heard the phrase, the coach answered, and the answer was spoken.
    await expect.poll(() => page.evaluate(() => (window as unknown as { __voice: string[] }).__voice.some((x) => x.startsWith("speak:"))), { timeout: 20_000 }).toBe(true);
    // Then it listens again by itself.
    await expect.poll(() => page.evaluate(() => (window as unknown as { __voice: string[] }).__voice.filter((x) => x === "listen").length), { timeout: 10_000 }).toBeGreaterThan(1);
    // Compact while talking: on a phone the screen above stays visible.
    const box = (await panel.boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(Math.min(500, h * 0.8) + 1);
    // The circle is fully visible, not squeezed by the panel.
    const orb = (await panel.locator('[data-ai-id="talk-orb"]').boundingBox())!;
    expect(orb.height).toBeGreaterThan(90);
    await expect(panel.locator('[data-ai-id="talk-end"]')).toBeInViewport();
    await panel.locator('[data-ai-id="talk-end"]').click();
    await expect(panel).toBeHidden();
  });
}

test("the coach box offers Talk when nothing is typed, Send once you type", async ({ page }) => {
  await fakeVoice(page, "hello");
  await startDemo(page);
  await page.keyboard.press("Control+j");
  const panel = page.locator("[data-coach-panel]");
  await expect(panel.getByRole("button", { name: "Talk with your coach" }).last()).toBeVisible();
  await panel.getByLabel("Message to your coach").fill("Hi");
  await expect(panel.getByRole("button", { name: "Send" })).toBeVisible();
});

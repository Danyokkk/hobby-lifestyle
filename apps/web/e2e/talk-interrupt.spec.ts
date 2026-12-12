import { expect, test, type Page } from "@playwright/test";

/**
 * Talking over the coach, like on a phone call: it stops speaking, listens, answers the new question in the
 * same conversation (it is told it was cut off), and a goodbye ends the voice conversation.
 * Headless browsers have no microphone, voices or recogniser, so all three are fakes:
 * - the microphone is silent (the level check never fires; the recogniser decides),
 * - the recogniser "hears" a queue of phrases when dictating, and the person talking over the coach while
 *   it speaks,
 * - the coach's first answer "speaks" until it is cut off; later answers end by themselves.
 */
async function fakeVoice(page: Page, phrases: string[], overTalk: string) {
  await page.addInitScript(
    ({ phrases, overTalk }) => {
      const w = window as unknown as Record<string, unknown>;
      const log: string[] = [];
      w.__voice = log;
      const queue = [...phrases];
      delete (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
      // A silent microphone: getUserMedia works, the level stays at zero.
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => {
            log.push("mic");
            const ctx = new AudioContext();
            return ctx.createMediaStreamDestination().stream;
          },
        },
      });
      class FakeRecognition {
        lang = "en-US";
        interimResults = false;
        continuous = false;
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        private timer = 0;
        start() {
          if (this.continuous) {
            // Listening while the coach speaks: the person starts talking over it after a moment.
            log.push("barge-listen");
            this.timer = window.setTimeout(() => this.onresult?.({ resultIndex: 0, results: [[{ transcript: overTalk }]] }), 1200);
            return;
          }
          log.push("listen");
          const phrase = queue.shift() ?? "";
          this.timer = window.setTimeout(() => {
            if (phrase) this.onresult?.({ resultIndex: 0, results: [[{ transcript: phrase }]] });
            window.setTimeout(() => this.onend?.(), 50);
          }, 300);
        }
        stop() {
          clearTimeout(this.timer);
          this.onend?.();
        }
        abort() {
          this.stop();
        }
      }
      w.webkitSpeechRecognition = FakeRecognition;
      w.SpeechRecognition = FakeRecognition;
      let first = true;
      let current: { onend?: () => void } | null = null;
      const synth = {
        speaking: false,
        speak(u: { text: string; onend?: () => void }) {
          if (!u.text.trim()) return;
          log.push("speak:" + u.text.slice(0, 40));
          current = u;
          // The first answer goes on until it is interrupted; the rest end by themselves.
          if (!first) setTimeout(() => u.onend?.(), 400);
          first = false;
        },
        cancel() {
          log.push("cancel");
          const u = current;
          current = null;
          u?.onend?.();
        },
        getVoices: () => [],
      };
      Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    },
    { phrases, overTalk },
  );
}

async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  const tour = page.getByText(/Live tutorial/);
  await tour.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  if (await tour.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

test("talking over the coach stops it and it answers the new question; a goodbye ends the voice chat", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeVoice(page, ["How long should my guitar sessions be?", "okay thanks, bye"], "wait, move it to Friday instead");
  const sent: Record<string, unknown>[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/assistant") && r.method() === "POST") sent.push(JSON.parse(r.postData() ?? "{}") as Record<string, unknown>);
  });
  await startDemo(page);
  await page.locator('[data-ai-id="talk-coach"]').click();
  const panel = page.locator("[data-coach-panel]");
  await expect(panel).toBeVisible();

  const voice = () => page.evaluate(() => (window as unknown as { __voice: string[] }).__voice);
  // The coach answered out loud, and listened while it spoke.
  await expect.poll(async () => (await voice()).some((x) => x.startsWith("speak:")), { timeout: 30_000 }).toBe(true);
  await expect.poll(async () => (await voice()).includes("barge-listen"), { timeout: 10_000 }).toBe(true);
  // They talked over it: it stopped speaking and listened again.
  await expect.poll(async () => (await voice()).includes("cancel"), { timeout: 10_000 }).toBe(true);
  // The goodbye went to the same conversation, marked as said over the last answer and as a goodbye.
  await expect.poll(() => sent.length, { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
  const [first, second] = sent;
  expect(first!.goodbye).toBeUndefined();
  expect(typeof second!.interrupted).toBe("string");
  expect(second!.goodbye).toBe(true);
  expect(second!.message).toBe("okay thanks, bye");
  expect(second!.threadId).toBeTruthy();
  // It said goodbye back, then the voice conversation ended (the chat itself stays).
  await expect(panel.locator('[data-ai-id="talk-end"]')).toHaveCount(0, { timeout: 20_000 });
  await expect(panel.getByText(/okay thanks, bye/)).toBeVisible();
  expect((await voice()).filter((x) => x.startsWith("speak:")).length).toBeGreaterThanOrEqual(2);
});

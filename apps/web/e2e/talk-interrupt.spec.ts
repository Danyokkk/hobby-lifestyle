import { expect, test, type Page } from "@playwright/test";

/**
 * Talking over the coach, like on a phone call: it stops speaking, listens, answers the new question in the
 * same conversation (it is told it was cut off), and a goodbye ends the voice conversation.
 * Headless browsers have no microphone, voices or recogniser, so they are fakes:
 * - the recogniser "hears" a queue of phrases when dictating; while the coach speaks it first hears the
 *   coach's own words coming back from the speakers (which must not interrupt), then the person;
 * - the coach's first answer "speaks" until it is cut off; later answers end by themselves.
 */
async function fakeVoice(page: Page, phrases: string[], overTalk: string) {
  await page.addInitScript(
    ({ phrases, overTalk }) => {
      const w = window as unknown as Record<string, unknown>;
      const log: string[] = [];
      w.__voice = log;
      const queue = [...phrases];
      let lastSpoken = "";
      let overTalkUsed = false;
      delete (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
      const result = (transcript: string, isFinal: boolean) => Object.assign([{ transcript }], { isFinal });
      class FakeRecognition {
        lang = "en-US";
        interimResults = false;
        continuous = false;
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        private timers: number[] = [];
        start() {
          if (this.continuous) {
            // Listening while the coach speaks: its own words come back first, then (once) the person cuts in.
            log.push("barge-listen");
            const echo = lastSpoken.split(/\s+/).slice(0, 6).join(" ");
            this.timers.push(window.setTimeout(() => this.onresult?.({ resultIndex: 0, results: [result(echo, true)] }), 300));
            if (!overTalkUsed) {
              overTalkUsed = true;
              this.timers.push(window.setTimeout(() => this.onresult?.({ resultIndex: 1, results: [result(echo, true), result(overTalk, true)] }), 1200));
            }
            return;
          }
          log.push("listen");
          const phrase = queue.shift() ?? "";
          this.timers.push(
            window.setTimeout(() => {
              if (phrase) this.onresult?.({ resultIndex: 0, results: [result(phrase, true)] });
              window.setTimeout(() => this.onend?.(), 50);
            }, 300),
          );
        }
        stop() {
          this.timers.forEach((t) => clearTimeout(t));
          this.timers = [];
          window.setTimeout(() => this.onend?.(), 30);
        }
        abort() {
          log.push("abort");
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
          lastSpoken = u.text;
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
  // They talked over it: it stopped speaking, and what they said went to the same conversation, marked as said
  // over the last answer. The coach's own words coming back from the speakers did not count.
  await expect.poll(async () => (await voice()).includes("cancel"), { timeout: 10_000 }).toBe(true);
  await expect.poll(() => sent.length, { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
  const [first, second] = sent;
  expect(first!.message).toBe("How long should my guitar sessions be?");
  expect(second!.message).toBe("wait, move it to Friday instead");
  expect(typeof second!.interrupted).toBe("string");
  expect(second!.threadId).toBeTruthy();
  // Then it listened normally again, and the goodbye ended the voice conversation (the chat itself stays).
  await expect.poll(() => sent.length, { timeout: 30_000 }).toBeGreaterThanOrEqual(3);
  const third = sent[2]!;
  expect(third.message).toBe("okay thanks, bye");
  expect(third.goodbye).toBe(true);
  expect(third.interrupted).toBeUndefined();
  await expect(panel.locator('[data-ai-id="talk-end"]')).toHaveCount(0, { timeout: 20_000 });
  await expect(panel.getByText(/okay thanks, bye/)).toBeVisible();
  // Only the person's three messages were sent: no echo of the coach turned into a message.
  expect(sent).toHaveLength(3);
});

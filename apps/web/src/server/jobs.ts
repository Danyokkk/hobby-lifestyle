import "server-only";

/**
 * Background work of the single server process (started from instrumentation.ts):
 * - the assistant's learning review every 10 minutes,
 * - Google Calendar sync for everyone connected every 5 minutes (changes made in Google come back),
 * - removal of demo accounts older than 7 days, every hour,
 * - lesson reminders and streak nudges (Web Push), every 2 minutes,
 * - removal of activity log rows older than 90 days, daily.
 */
const g = globalThis as unknown as { __hobbyJobs?: boolean };

export function startJobs() {
  if (g.__hobbyJobs) return;
  g.__hobbyJobs = true;
  const safe = (name: string, fn: () => Promise<unknown>) => async () => {
    try {
      await fn();
    } catch (err) {
      console.error(`[jobs] ${name} failed:`, err instanceof Error ? err.message : err);
    }
  };
  const review = safe("assistant review", async () => {
    const { runReview } = await import("./assistant/reviewer");
    const { setSetting } = await import("./settings");
    let outcome: string;
    try {
      const r = await runReview();
      outcome = "reviewed" in r ? `reviewed ${r.reviewed} messages: ${r.created} new, ${r.updated} updated` : "skipped" in r ? String(r.skipped) : `failed: ${r.error}`;
    } catch (err) {
      outcome = `failed: ${err instanceof Error ? err.message : String(err)}`;
    }
    console.log(`[jobs] assistant review: ${outcome}`);
    // A heartbeat for the admin panel: proof the loop is running even when there is nothing to learn yet.
    await setSetting("learning.lastCheck", { at: new Date().toISOString(), outcome });
  });
  const calendar = safe("calendar sync", async () => {
    const { syncEveryone } = await import("./google/sync");
    await syncEveryone();
  });
  const demos = safe("demo cleanup", async () => {
    const { removeOldDemos } = await import("./demo");
    const n = await removeOldDemos();
    if (n) console.log(`[jobs] removed ${n} old demo accounts`);
  });
  const reminders = safe("reminders", async () => {
    const { runReminders } = await import("./push");
    const r = await runReminders();
    if (r.lessons || r.nudges) console.log(`[jobs] reminders: ${r.lessons} lessons, ${r.nudges} streak nudges`);
  });
  const prune = safe("activity cleanup", async () => {
    const { pruneActivity } = await import("./activity");
    const n = await pruneActivity();
    if (n) console.log(`[jobs] removed ${n} activity rows older than 90 days`);
  });
  setTimeout(prune, 120_000);
  setInterval(prune, 24 * 60 * 60_000);
  setTimeout(reminders, 20_000);
  setInterval(reminders, 2 * 60_000);
  setTimeout(review, 60_000);
  setInterval(review, 10 * 60_000);
  setTimeout(calendar, 30_000);
  setInterval(calendar, 5 * 60_000);
  setTimeout(demos, 90_000);
  setInterval(demos, 60 * 60_000);
  console.log("[jobs] background jobs started");
}

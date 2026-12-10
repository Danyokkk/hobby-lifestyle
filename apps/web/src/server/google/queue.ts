import "server-only";

/**
 * Plan changes mark the user's Google Calendar as out of date; the sync runs shortly after
 * (debounced, so ten quick edits cause one sync). The worker is registered by ./sync.ts.
 */
type Runner = (userId: string) => Promise<void>;
const g = globalThis as unknown as { __hobbyCal?: { timers: Map<string, NodeJS.Timeout>; runner?: Runner } };
g.__hobbyCal ??= { timers: new Map() };
const state = g.__hobbyCal;

export function registerCalendarRunner(runner: Runner) {
  state.runner = runner;
}

export function queueCalendarSync(userId: string, delayMs = 2500) {
  const old = state.timers.get(userId);
  if (old) clearTimeout(old);
  state.timers.set(
    userId,
    setTimeout(() => {
      state.timers.delete(userId);
      state.runner?.(userId).catch(() => {});
    }, delayMs),
  );
}

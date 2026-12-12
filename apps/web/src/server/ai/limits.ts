/**
 * Small in-memory rate limits (one app server). They protect the free AI allowances and keep one person
 * from using up everyone's share. A restart forgets them, which only ever errs on the generous side.
 */

const hits = new Map<string, number[]>();
const cooling = new Map<string, number>();

/** Count one use of `key` if fewer than `limit` happened in the last `windowMs`. */
export function take(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfter: number } {
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return { ok: false, retryAfter: Math.max(1, Math.ceil((list[0]! + windowMs - now) / 1000)) };
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) prune(now);
  return { ok: true, retryAfter: 0 };
}

/** Would `take` succeed, without counting? */
export function peek(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  return (hits.get(key) ?? []).filter((t) => now - t < windowMs).length < limit;
}

/** Give a provider a rest after it said it is busy or down. */
export function coolDown(id: string, seconds: number, now = Date.now()) {
  cooling.set(id, now + Math.max(1, seconds) * 1000);
}

/** Seconds until the provider may be asked again (0 when it is ready). */
export function coolingFor(id: string, now = Date.now()): number {
  const until = cooling.get(id) ?? 0;
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

function prune(now: number) {
  for (const [k, list] of hits) if (!list.some((t) => now - t < 86_400_000)) hits.delete(k);
}

/** For tests. */
export function resetLimits() {
  hits.clear();
  cooling.clear();
}

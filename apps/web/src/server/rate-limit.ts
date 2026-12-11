import "server-only";

/**
 * A small in-memory limiter for the few doors anyone can knock on (the admin password, one-click demo
 * accounts). One process serves the app, so memory is enough; a restart simply forgets old counts.
 */
const hits = new Map<string, number[]>();

/** True when `key` may go ahead: at most `max` times per `windowMs`. */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return true;
}

/** The visitor's address behind Caddy (or the Cloudflare backup proxy). */
export function clientIp(h: Headers): string {
  return h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

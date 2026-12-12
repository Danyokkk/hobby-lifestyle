import "server-only";

/**
 * A small in-memory limiter for the few doors anyone can knock on (the admin password, one-click demo
 * accounts). One process serves the app, so memory is enough; a restart simply forgets old counts.
 */
import { take } from "./ai/limits";

/** True when `key` may go ahead: at most `max` times per `windowMs` (the same limiter the coach uses). */
export function allow(key: string, max: number, windowMs: number): boolean {
  return take(key, max, windowMs).ok;
}

/** The visitor's address behind Caddy (or the Cloudflare backup proxy). */
export function clientIp(h: Headers): string {
  return h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

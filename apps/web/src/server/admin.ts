import "server-only";
import { cookies } from "next/headers";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@hobby/config/env";
import type { SessionUser } from "@/lib/session";

/**
 * Admin access, any of:
 * - the developer, or an address in ADMIN_EMAILS, signed in with Google: straight in, no password. Google has
 *   proved the address; email sign-up does not check addresses, so a password session on the same address
 *   still needs the admin password;
 * - users with role "admin";
 * - anyone who unlocked /admin with ADMIN_PASSWORD (the same password as version 1): a signed cookie, 12 hours.
 */
const COOKIE = "hobby_admin";

/** The developer's address, as a SHA-256 hash: the repository is public, the address is not. */
const DEVELOPERS = new Set(["2b976695704bf54ada7447fea42bdb44b9d389cff463c50f9bbbfe7edc641141"]);

export function isDeveloper(email: string | null | undefined, signInMethod: string | null | undefined): boolean {
  if (signInMethod !== "google" || !email) return false;
  const address = email.trim().toLowerCase();
  if (DEVELOPERS.has(createHash("sha256").update(address).digest("hex"))) return true;
  return env()
    .ADMIN_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(address);
}

function sign(value: string) {
  return createHmac("sha256", env().APP_SECRET).update(value).digest("hex");
}

export async function isAdmin(user: SessionUser | null): Promise<boolean> {
  if (user?.role === "admin") return true;
  if (user && isDeveloper(user.email, user.signInMethod)) return true;
  const c = (await cookies()).get(COOKIE)?.value;
  if (!c) return false;
  const [exp, mac] = c.split(".");
  if (!exp || !mac || Number(exp) < Date.now()) return false;
  const want = Buffer.from(sign(exp));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

export async function unlockAdmin(password: string): Promise<boolean> {
  const expected = env().ADMIN_PASSWORD;
  if (!expected) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const exp = String(Date.now() + 12 * 3600_000);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().PUBLIC_URL.startsWith("https"),
    path: "/",
    maxAge: 12 * 3600,
  });
  return true;
}

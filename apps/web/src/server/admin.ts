import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@hobby/config/env";
import type { SessionUser } from "@/lib/session";

/**
 * Admin access: users with role "admin", or anyone who unlocked /admin with ADMIN_PASSWORD
 * (the same password as version 1). The unlock is a signed cookie, valid for 12 hours.
 */
const COOKIE = "hobby_admin";

function sign(value: string) {
  return createHmac("sha256", env().APP_SECRET).update(value).digest("hex");
}

export async function isAdmin(user: SessionUser | null): Promise<boolean> {
  if (user?.role === "admin") return true;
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

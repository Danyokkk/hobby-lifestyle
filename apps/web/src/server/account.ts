import "server-only";
import { and, eq } from "drizzle-orm";
import { account, db } from "@hobby/db";

/** Which ways of signing in this account has, for Settings → Sign-in. */
export async function signInWays(userId: string): Promise<{ password: boolean; google: boolean }> {
  const rows = await db().select({ provider: account.providerId }).from(account).where(eq(account.userId, userId));
  return { password: rows.some((r) => r.provider === "credential"), google: rows.some((r) => r.provider === "google") };
}

/** Before an account is deleted: takes back the access it was given to Google. Never holds up the deletion. */
export async function revokeGoogle(userId: string): Promise<void> {
  try {
    const [a] = await db()
      .select({ refresh: account.refreshToken, access: account.accessToken })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, "google")));
    const token = a?.refresh ?? a?.access;
    if (!token) return;
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(4000),
    });
  } catch (err) {
    console.warn("[account] Google access was not revoked:", err instanceof Error ? err.name : err);
  }
}

"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import { signInWays } from "@/server/account";
import { allow } from "@/server/rate-limit";
import { track } from "@/server/analytics";

export type DeleteResult = { ok: true } | { ok: false; reason: "password" | "sign-in-again" | "too-many" | "failed" };

/**
 * Deletes the signed-in person's own account and everything in it (the database removes the rest with it).
 * It cannot be undone, so an open browser is not enough: accounts with a password must give it, the others
 * must have signed in within the last day.
 */
export async function deleteAccountAction(input: { password?: string }): Promise<DeleteResult> {
  const u = await requireUser();
  const { password } = z.object({ password: z.string().max(256).optional() }).parse(input);
  if (!allow(`delete-account:${u.id}`, 5, 10 * 60_000)) return { ok: false, reason: "too-many" };
  if ((await signInWays(u.id)).password && !password) return { ok: false, reason: "password" };
  try {
    await auth().api.deleteUser({ body: password ? { password } : {}, headers: await headers() });
  } catch (err) {
    const code = (err as { body?: { code?: string } }).body?.code ?? "";
    if (code === "INVALID_PASSWORD") return { ok: false, reason: "password" };
    if (code === "SESSION_EXPIRED" || code === "SESSION_NOT_FRESH") return { ok: false, reason: "sign-in-again" };
    console.error("[account] delete failed:", code || (err instanceof Error ? err.name : err));
    return { ok: false, reason: "failed" };
  }
  track("account_deleted");
  return { ok: true };
}

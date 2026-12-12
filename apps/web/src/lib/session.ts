import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, profile } from "@hobby/db";
import { auth } from "./auth";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  isDemo: boolean;
  /** How this session was opened: google, email, passkey, demo (null for sessions from before this was kept). */
  signInMethod: string | null;
};

/** The signed-in user for this request, or null. Cached per request. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: string; isDemo?: boolean };
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    image: u.image ?? null,
    role: u.role ?? "user",
    isDemo: Boolean(u.isDemo),
    signInMethod: (s.session as { signInMethod?: string | null }).signInMethod ?? null,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export const currentProfile = cache(async (userId: string) => {
  const [p] = await db().select().from(profile).where(eq(profile.userId, userId)).limit(1);
  if (p) return p;
  const [created] = await db().insert(profile).values({ userId }).onConflictDoNothing().returning();
  if (created) return created;
  const [again] = await db().select().from(profile).where(eq(profile.userId, userId)).limit(1);
  return again!;
});

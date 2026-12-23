import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, profile } from "@hobby/db";

/**
 * The person's profile row, read once per page: the layout, the clock and the page itself all need it, and
 * every extra query is a trip to the database. Undefined until the row exists.
 */
export const profileRow = cache(async (userId: string) => {
  const [p] = await db().select().from(profile).where(eq(profile.userId, userId)).limit(1);
  return p;
});

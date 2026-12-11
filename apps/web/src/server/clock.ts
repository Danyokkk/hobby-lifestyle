import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, profile } from "@hobby/db";
import { localNow } from "@/lib/time";

/**
 * The person's own "now": their calendar date and minutes past midnight in the time zone their browser
 * reported. The server runs in UTC, so without this a lesson at 00:30 in Cyprus would still be "yesterday".
 * Cached for one request.
 */
export const userClock = cache(async (userId: string) => {
  const [p] = await db().select({ tz: profile.timezone }).from(profile).where(eq(profile.userId, userId));
  let tz = p?.tz || "UTC";
  // A brand-new account is still on the default until the browser reports its zone: use the device's cookie.
  if (tz === "UTC") tz = (await deviceZone()) ?? tz;
  return { tz, ...localNow(tz) };
});

async function deviceZone(): Promise<string | null> {
  try {
    const raw = (await cookies()).get("tz")?.value;
    const tz = raw ? decodeURIComponent(raw) : "";
    if (!tz || tz.length > 64) return null;
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return null; // no request (a background job) or an unknown zone
  }
}

import "server-only";
import { eq } from "drizzle-orm";
import { appSetting, db } from "@hobby/db";

const cache = new Map<string, { value: unknown; at: number }>();
const TTL = 15_000;

/** Admin-controlled setting with an environment fallback (cached for 15 s). */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return (hit.value === undefined || hit.value === "" ? fallback : hit.value) as T;
  try {
    const [row] = await db().select().from(appSetting).where(eq(appSetting.key, key)).limit(1);
    const value = row?.value as T | undefined;
    cache.set(key, { value, at: Date.now() });
    return value === undefined || value === "" ? fallback : value;
  } catch {
    return fallback;
  }
}

export async function setSetting(key: string, value: unknown) {
  await db()
    .insert(appSetting)
    .values({ key, value })
    .onConflictDoUpdate({ target: appSetting.key, set: { value } });
  cache.delete(key);
}

import "server-only";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, newId, notification, profile, user, type NotifyKind, type NotifyPrefs } from "@hobby/db";
import { noticeText, type StoredNotice } from "@/lib/notices";

/**
 * Stored notifications: security (a sign-in from a new device), achievements (a level, a milestone, a streak),
 * the coach's own changes, and announcements from the team. Each event is stored once per person (its key),
 * shown in the bell on every device, and sent as a push notification to devices that allowed it.
 * Security notices cannot be turned off in the app; the rest follow the person's choices in Settings.
 */
export type NotifyInput = { kind: NotifyKind; key: string; title?: string; body?: string; href?: string; data?: Record<string, string | number | boolean> };

/** On unless they turned it off. Security is always shown in the app. */
export function wants(prefs: NotifyPrefs | null | undefined, kind: NotifyKind, channel: "app" | "push"): boolean {
  if (kind === "security" && channel === "app") return true;
  return prefs?.[kind]?.[channel] !== false;
}

export async function notify(userId: string, n: NotifyInput): Promise<boolean> {
  try {
    const [p] = await db().select({ prefs: profile.notifyPrefs, lang: profile.lang }).from(profile).where(eq(profile.userId, userId));
    if (!wants(p?.prefs, n.kind, "app")) return false;
    const [row] = await db()
      .insert(notification)
      .values({ id: newId("ntf"), userId, kind: n.kind, key: n.key.slice(0, 120), title: (n.title ?? "").slice(0, 120), body: (n.body ?? "").slice(0, 600), href: n.href ?? "/today", data: n.data ?? {} })
      .onConflictDoNothing()
      .returning();
    if (!row) return false; // already told
    if (wants(p?.prefs, n.kind, "push")) void push(userId, row, p?.lang ?? "en");
    return true;
  } catch (err) {
    console.warn("[notify]", err instanceof Error ? err.message : err);
    return false;
  }
}

async function push(userId: string, row: typeof notification.$inferSelect, lang: string) {
  try {
    const { sendToUser } = await import("./push");
    const text = noticeText(row, lang);
    await sendToUser(userId, { title: text.title, body: text.body, url: row.href, tag: row.key });
  } catch {
    /* push is a bonus: the bell has it */
  }
}

function toClient(r: typeof notification.$inferSelect): StoredNotice {
  return { id: r.id, kind: r.kind, title: r.title, body: r.body, href: r.href, data: r.data, readAt: r.readAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString() };
}

export async function storedNotices(userId: string, limit = 30, before?: string): Promise<StoredNotice[]> {
  const rows = await db()
    .select()
    .from(notification)
    .where(and(eq(notification.userId, userId), before ? sql`${notification.createdAt} < ${new Date(before)}` : undefined))
    .orderBy(desc(notification.createdAt))
    .limit(Math.min(100, limit));
  return rows.map(toClient);
}

export async function unreadCount(userId: string): Promise<number> {
  const [r] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(notification)
    .where(and(eq(notification.userId, userId), isNull(notification.readAt)));
  return r?.n ?? 0;
}

export async function markRead(userId: string, ids: string[] | "all"): Promise<void> {
  await db()
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.userId, userId), isNull(notification.readAt), ids === "all" ? undefined : inArray(notification.id, ids.slice(0, 100))));
}

/** An announcement from the team to everyone (real accounts, or including demos) or to one person. */
export async function broadcast(a: { title: string; body: string; href: string; audience: "real" | "all" | { userId: string } }): Promise<number> {
  const key = `announce-${newId("a")}`;
  const ids =
    typeof a.audience === "object"
      ? [a.audience.userId]
      : (await db().select({ id: user.id }).from(user).where(a.audience === "real" ? eq(user.isDemo, false) : undefined)).map((u) => u.id);
  let sent = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const results = await Promise.all(ids.slice(i, i + 50).map((id) => notify(id, { kind: "announcement", key, title: a.title, body: a.body, href: a.href })));
    sent += results.filter(Boolean).length;
  }
  return sent;
}

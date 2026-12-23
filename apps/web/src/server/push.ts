import "server-only";
import * as webpush from "web-push";
import { and, eq, isNull } from "drizzle-orm";
import { db, goal, newId, practice, profile, pushSubscription } from "@hobby/db";
import { BRAND } from "@hobby/config";
import { translate } from "@/lib/i18n";
import { timeToMinutes } from "@/lib/utils";
import { getSetting, setSetting } from "./settings";
import { activeDays, streakFrom } from "./data";
import { localNow } from "@/lib/time";

type Vapid = { publicKey: string; privateKey: string };

/** The app's Web Push keys: made once by the server and kept in its settings (no one has to handle them). */
async function vapid(): Promise<Vapid> {
  let keys = await getSetting<Vapid | null>("push.vapid", null);
  if (!keys?.publicKey) {
    keys = webpush.generateVAPIDKeys();
    await setSetting("push.vapid", keys);
  }
  webpush.setVapidDetails(`mailto:hello@${new URL(BRAND.url).hostname}`, keys.publicKey, keys.privateKey);
  return keys;
}

export async function pushPublicKey(): Promise<string> {
  return (await vapid()).publicKey;
}

export type PushJson = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function subscribe(userId: string, sub: PushJson, userAgent: string) {
  await db()
    .insert(pushSubscription)
    .values({ id: newId("push"), userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent: userAgent.slice(0, 200) })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}

export async function unsubscribe(userId: string, endpoint: string) {
  await db().delete(pushSubscription).where(and(eq(pushSubscription.userId, userId), eq(pushSubscription.endpoint, endpoint)));
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** Sends to every device of a person; forgets devices that are gone. Returns how many got it. */
export async function sendToUser(userId: string, msg: PushMessage): Promise<number> {
  await vapid();
  const subs = await db().select().from(pushSubscription).where(eq(pushSubscription.userId, userId));
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 60 * 30, urgency: "high" });
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db().delete(pushSubscription).where(eq(pushSubscription.id, s.id));
      }
    }),
  );
  return sent;
}


/**
 * Every few minutes: "starts in 15 minutes" for each lesson, and one evening nudge when a streak is
 * about to break. Only for people who turned reminders on, in their own time zone and language.
 */
export async function runReminders(): Promise<{ lessons: number; nudges: number }> {
  const users = [...new Set((await db().select({ userId: pushSubscription.userId }).from(pushSubscription)).map((r) => r.userId))];
  let lessons = 0;
  let nudges = 0;
  for (const userId of users) {
    const [p] = await db().select({ tz: profile.timezone, lang: profile.lang, prefs: profile.notifyPrefs }).from(profile).where(eq(profile.userId, userId));
    if (p?.prefs?.reminder?.push === false) continue; // turned off in Settings → Notifications
    let now: { date: string; minutes: number };
    try {
      now = localNow(p?.tz || "UTC");
    } catch {
      now = localNow("UTC");
    }
    const tr = (s: string, v?: Record<string, string | number>) => translate(s, p?.lang ?? "en", v);
    const today = await db()
      .select({ id: practice.id, title: practice.title, start: practice.start, minutes: practice.minutes, remindedAt: practice.remindedAt, hobby: goal.hobby, emoji: goal.emoji })
      .from(practice)
      .innerJoin(goal, eq(goal.id, practice.goalId))
      .where(and(eq(practice.userId, userId), eq(practice.date, now.date), eq(practice.status, "planned"), eq(goal.status, "active")));
    for (const s of today) {
      const inMin = timeToMinutes(s.start) - now.minutes;
      if (s.remindedAt || inMin < 0 || inMin > 15) continue;
      await sendToUser(userId, {
        title: tr("{title} at {time}", { title: s.title, time: s.start }),
        body: tr("{minutes} minutes of {hobby}. Tap to start the lesson.", { minutes: s.minutes, hobby: tr(s.hobby) }),
        url: `/lesson/${s.id}`,
        tag: `lesson-${s.id}`,
      });
      await db().update(practice).set({ remindedAt: new Date() }).where(and(eq(practice.id, s.id), isNull(practice.remindedAt)));
      lessons++;
    }
    // Evening nudge: a streak that would break tonight, and nothing else planned later today.
    const later = today.some((s) => timeToMinutes(s.start) > now.minutes);
    if (now.minutes >= 19 * 60 && now.minutes < 22 * 60 && !later) {
      const subs = await db().select({ id: pushSubscription.id, last: pushSubscription.lastNudgeOn }).from(pushSubscription).where(eq(pushSubscription.userId, userId));
      if (subs.every((x) => x.last === now.date)) continue;
      // Their own day, not the server's: someone who already practised must not be told to.
      const streak = streakFrom(await activeDays(userId, now.date), now.date);
      if (streak.current > 0 && !streak.today) {
        await sendToUser(userId, {
          title: tr("Keep your {n}-day streak", { n: streak.current }),
          body: tr("Ten minutes today is enough. Tap to practise."),
          url: "/today",
          tag: "streak",
        });
        nudges++;
      }
      await db().update(pushSubscription).set({ lastNudgeOn: now.date }).where(eq(pushSubscription.userId, userId));
    }
  }
  return { lessons, nudges };
}

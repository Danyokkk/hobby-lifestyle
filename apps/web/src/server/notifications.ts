import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { db, googleLink, xpEvent } from "@hobby/db";
import { daysBetween } from "@/lib/utils";
import { userClock } from "./clock";
import { dashboard } from "./data";

/** One line in the bell. The text is written on the client, in the app's language. */
export type Notice =
  | { id: string; kind: "session"; at: string; href: string; title: string; hobby: string; emoji: string; date: string; start: string; today: boolean }
  | { id: string; kind: "streak"; at: string; href: string; days: number }
  | { id: string; kind: "habits"; at: string; href: string; left: number }
  | { id: string; kind: "deadline"; at: string; href: string; target: string; daysLeft: number; emoji: string }
  | { id: string; kind: "xp"; at: string; href: string; points: number; label: string; what: string }
  | { id: string; kind: "calendar"; at: string; href: string };

/** What deserves your attention now, newest first: today's lesson, a streak at risk, habits, deadlines, rewards. */
export async function notifications(userId: string): Promise<Notice[]> {
  const today = (await userClock(userId)).date;
  const morning = `${today}T00:00:00.000Z`;
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [d, xp, [link]] = await Promise.all([
    dashboard(userId),
    db()
      .select()
      .from(xpEvent)
      .where(and(eq(xpEvent.userId, userId), gt(xpEvent.at, weekAgo), gt(xpEvent.points, 0)))
      .orderBy(desc(xpEvent.at))
      .limit(6),
    db().select({ status: googleLink.status, lastError: googleLink.lastError }).from(googleLink).where(eq(googleLink.userId, userId)),
  ]);
  const out: Notice[] = [];
  if (d.next) {
    const s = d.next.s;
    out.push({ id: `session-${s.id}-${today}`, kind: "session", at: morning, href: `/lesson/${s.id}`, title: s.title, hobby: d.next.g.hobby, emoji: d.next.g.emoji, date: s.date, start: s.start, today: s.date === today });
  }
  if (d.streak.current > 0 && !d.streak.today) out.push({ id: `streak-${today}`, kind: "streak", at: morning, href: "/today", days: d.streak.current });
  const left = d.habits.filter((h) => !h.days.includes(today)).length;
  if (left > 0) out.push({ id: `habits-${today}`, kind: "habits", at: morning, href: "/habits", left });
  for (const { goal: g } of d.goals) {
    const n = daysBetween(today, g.deadline);
    if (n >= 0 && n <= 7) out.push({ id: `deadline-${g.id}-${today}`, kind: "deadline", at: morning, href: `/goals/${g.id}`, target: g.target, daysLeft: n, emoji: g.emoji });
  }
  if (link && (link.status !== "connected" || (link.lastError ?? "").trim()))
    out.push({ id: `calendar-${today}`, kind: "calendar", at: morning, href: "/connections" });
  for (const e of xp) out.push({ id: e.id, kind: "xp", at: e.at.toISOString(), href: "/stats", points: e.points, label: e.label, what: e.kind });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

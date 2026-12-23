import "server-only";
import { and, asc, desc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { db, goal, googleLink, habit, habitLog, practice, xpEvent } from "@hobby/db";
import { addDays, daysBetween } from "@/lib/utils";
import { userClock } from "./clock";
import { activeDays, streakFrom } from "./data";

/** One line in the bell. The text is written on the client, in the app's language. */
export type Notice =
  | { id: string; kind: "session"; at: string; href: string; title: string; hobby: string; emoji: string; date: string; start: string; today: boolean }
  | { id: string; kind: "streak"; at: string; href: string; days: number }
  | { id: string; kind: "habits"; at: string; href: string; left: number }
  | { id: string; kind: "deadline"; at: string; href: string; target: string; daysLeft: number; emoji: string }
  | { id: string; kind: "xp"; at: string; href: string; points: number; label: string; what: string }
  | { id: string; kind: "calendar"; at: string; href: string };

/**
 * What deserves your attention now, newest first: today's lesson, a streak at risk, habits, deadlines, rewards.
 * Every open tab asks for this once a minute, so it reads only what it shows (not the whole dashboard).
 */
export async function notifications(userId: string): Promise<Notice[]> {
  const today = (await userClock(userId)).date;
  const morning = `${today}T00:00:00.000Z`;
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [[next], days, [habits], deadlines, xp, [link]] = await Promise.all([
    db()
      .select({ id: practice.id, title: practice.title, date: practice.date, start: practice.start, hobby: goal.hobby, emoji: goal.emoji })
      .from(practice)
      .innerJoin(goal, eq(goal.id, practice.goalId))
      .where(and(eq(practice.userId, userId), eq(practice.status, "planned"), eq(goal.status, "active"), gte(practice.date, today), lte(practice.date, addDays(today, 14))))
      .orderBy(asc(practice.date), asc(practice.start))
      .limit(1),
    activeDays(userId, today),
    db()
      .select({ left: sql<number>`count(*) filter (where ${habitLog.habitId} is null)::int` })
      .from(habit)
      .leftJoin(habitLog, and(eq(habitLog.habitId, habit.id), eq(habitLog.date, today)))
      .where(and(eq(habit.userId, userId), eq(habit.archived, false))),
    db()
      .select({ id: goal.id, target: goal.target, deadline: goal.deadline, emoji: goal.emoji })
      .from(goal)
      .where(and(eq(goal.userId, userId), eq(goal.status, "active"), gte(goal.deadline, today), lte(goal.deadline, addDays(today, 7)))),
    db()
      .select()
      .from(xpEvent)
      .where(and(eq(xpEvent.userId, userId), gt(xpEvent.at, weekAgo), gt(xpEvent.points, 0)))
      .orderBy(desc(xpEvent.at))
      .limit(6),
    db().select({ status: googleLink.status, lastError: googleLink.lastError }).from(googleLink).where(eq(googleLink.userId, userId)),
  ]);
  const out: Notice[] = [];
  if (next) out.push({ id: `session-${next.id}-${today}`, kind: "session", at: morning, href: `/lesson/${next.id}`, title: next.title, hobby: next.hobby, emoji: next.emoji, date: next.date, start: next.start, today: next.date === today });
  const streak = streakFrom(days, today);
  if (streak.current > 0 && !streak.today) out.push({ id: `streak-${today}`, kind: "streak", at: morning, href: "/today", days: streak.current });
  const left = habits?.left ?? 0;
  if (left > 0) out.push({ id: `habits-${today}`, kind: "habits", at: morning, href: "/habits", left });
  for (const g of deadlines) out.push({ id: `deadline-${g.id}-${today}`, kind: "deadline", at: morning, href: `/goals/${g.id}`, target: g.target, daysLeft: daysBetween(today, g.deadline), emoji: g.emoji });
  if (link && (link.status !== "connected" || (link.lastError ?? "").trim()))
    out.push({ id: `calendar-${today}`, kind: "calendar", at: morning, href: "/connections" });
  for (const e of xp) out.push({ id: e.id, kind: "xp", at: e.at.toISOString(), href: "/stats", points: e.points, label: e.label, what: e.kind });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

import "server-only";
import { and, asc, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import { XP, hobbyStyle, levelFor } from "@hobby/config";
import {
  db,
  goal,
  habit,
  habitLog,
  milestone,
  newId,
  practice,
  profile,
  skill,
  user,
  xpEvent,
  type FreeSlot,
} from "@hobby/db";
import { addDays, isoDate, weekStart } from "@/lib/utils";
import type { GoalInput, PlanDraft, ScheduledSession } from "./planner";
import { schedule, steps, weeksBetween } from "./planner";
import { queueCalendarSync } from "./google/queue";

export type Goal = typeof goal.$inferSelect;
export type Practice = typeof practice.$inferSelect;
export type Habit = typeof habit.$inferSelect;
export type Milestone = typeof milestone.$inferSelect;
export type Skill = typeof skill.$inferSelect;

/* ------------------------------------------------------------------ XP and streaks */

export async function awardXp(userId: string, kind: string, points: number, label = "") {
  const [before] = await db().select({ xp: profile.xp }).from(profile).where(eq(profile.userId, userId));
  const [after] = await db()
    .update(profile)
    .set({ xp: sql`${profile.xp} + ${points}` })
    .where(eq(profile.userId, userId))
    .returning({ xp: profile.xp });
  await db().insert(xpEvent).values({ id: newId("xp"), userId, kind, points, label });
  const prev = levelFor(before?.xp ?? 0).level;
  const next = levelFor(after?.xp ?? 0);
  return { xp: after?.xp ?? 0, level: next.level, levelUp: next.level > prev, points };
}

/** Days (ISO) with any practice done or habit ticked, newest first, for the last `days` days. */
export async function activeDays(userId: string, days = 120): Promise<Set<string>> {
  const from = addDays(isoDate(), -days);
  const [done, ticks] = await Promise.all([
    db()
      .select({ date: practice.date })
      .from(practice)
      .where(and(eq(practice.userId, userId), eq(practice.status, "done"), gte(practice.date, from))),
    db()
      .select({ date: habitLog.date })
      .from(habitLog)
      .innerJoin(habit, eq(habit.id, habitLog.habitId))
      .where(and(eq(habit.userId, userId), gte(habitLog.date, from))),
  ]);
  return new Set([...done.map((d) => d.date), ...ticks.map((t) => t.date)]);
}

export function streakFrom(daysSet: Set<string>, today = isoDate()): { current: number; best: number; today: boolean } {
  let current = 0;
  let cursor = daysSet.has(today) ? today : addDays(today, -1);
  while (daysSet.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  const sorted = [...daysSet].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current), today: daysSet.has(today) };
}

/* ------------------------------------------------------------------ Goals and plans */

export async function goalsOf(userId: string, status: "active" | "all" = "active") {
  const where = status === "active" ? and(eq(goal.userId, userId), eq(goal.status, "active")) : eq(goal.userId, userId);
  return db().select().from(goal).where(where).orderBy(desc(goal.createdAt));
}

export async function goalDetail(userId: string, goalId: string) {
  const [g] = await db().select().from(goal).where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  if (!g) return null;
  const [ms, sessions, skills] = await Promise.all([
    db().select().from(milestone).where(eq(milestone.goalId, g.id)).orderBy(asc(milestone.week)),
    db().select().from(practice).where(eq(practice.goalId, g.id)).orderBy(asc(practice.date), asc(practice.start)),
    db().select().from(skill).where(eq(skill.goalId, g.id)).orderBy(asc(skill.position)),
  ]);
  return { goal: g, milestones: ms, sessions, skills };
}

export async function saveDraftAsGoal(userId: string, input: GoalInput, draft: PlanDraft, source: "ai" | "builtin") {
  const start = input.startDate ?? isoDate();
  const weeks = weeksBetween(start, input.deadline);
  const style = hobbyStyle(input.hobby);
  const goalId = newId("goal");
  // Times other goals already use, so the new plan never lands on top of them.
  const busy = await db()
    .select({ date: practice.date, start: practice.start, minutes: practice.minutes })
    .from(practice)
    .where(and(eq(practice.userId, userId), eq(practice.status, "planned"), gte(practice.date, start < isoDate() ? isoDate() : start)));
  const scheduled: ScheduledSession[] = schedule(draft, input, start, busy);
  await db().transaction(async (tx) => {
    await tx.insert(goal).values({
      id: goalId,
      userId,
      hobby: style.name === input.hobby ? style.name : input.hobby,
      emoji: style.emoji,
      color: style.color,
      target: input.target,
      level: input.level,
      startDate: start,
      deadline: input.deadline,
      weeks,
      summary: draft.summary,
      source,
    });
    if (draft.weeks.length)
      await tx.insert(milestone).values(
        draft.weeks.map((w) => ({
          id: newId("ms"),
          goalId,
          week: w.week,
          title: w.milestone.title,
          detail: w.milestone.detail,
        })),
      );
    if (scheduled.length)
      await tx.insert(practice).values(
        scheduled.map((s) => ({
          id: newId("ps"),
          userId,
          goalId,
          week: s.week,
          date: s.date,
          start: s.start,
          minutes: s.minutes,
          title: s.title,
          detail: s.detail,
          steps: steps(s),
          resources: s.resources,
        })),
      );
    if (draft.skills.length)
      await tx.insert(skill).values(
        draft.skills.map((t, i) => ({ id: newId("sk"), userId, goalId, title: t, position: i })),
      );
    if (draft.habits.length)
      await tx.insert(habit).values(
        draft.habits.map((h) => ({
          id: newId("hb"),
          userId,
          goalId,
          title: h.title,
          emoji: h.emoji,
          perWeek: h.perWeek,
          color: style.color,
        })),
      );
    await tx
      .update(profile)
      .set({ onboarded: true, sessionMinutes: input.minutes, freeSlots: input.freeSlots })
      .where(eq(profile.userId, userId));
  });
  queueCalendarSync(userId);
  return { goalId, sessions: scheduled.length, weeks };
}

export async function archiveGoal(userId: string, goalId: string) {
  await db()
    .update(goal)
    .set({ status: "archived" })
    .where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  queueCalendarSync(userId);
}

export async function deleteGoal(userId: string, goalId: string) {
  await db().delete(goal).where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  queueCalendarSync(userId);
}

/* ------------------------------------------------------------------ Sessions */

export async function sessionsBetween(userId: string, from: string, to: string) {
  return db()
    .select({ s: practice, g: { hobby: goal.hobby, emoji: goal.emoji, color: goal.color, status: goal.status } })
    .from(practice)
    .innerJoin(goal, eq(goal.id, practice.goalId))
    .where(
      and(eq(practice.userId, userId), gte(practice.date, from), lte(practice.date, to), eq(goal.status, "active")),
    )
    .orderBy(asc(practice.date), asc(practice.start));
}

export type SessionWithGoal = Awaited<ReturnType<typeof sessionsBetween>>[number];

export async function getSession(userId: string, id: string) {
  const [row] = await db()
    .select({ s: practice, g: { hobby: goal.hobby, emoji: goal.emoji, color: goal.color, status: goal.status } })
    .from(practice)
    .innerJoin(goal, eq(goal.id, practice.goalId))
    .where(and(eq(practice.id, id), eq(practice.userId, userId)));
  return row ?? null;
}

export async function updateSession(
  userId: string,
  id: string,
  patch: Partial<Pick<Practice, "date" | "start" | "minutes" | "title" | "detail" | "note" | "status">>,
) {
  const [row] = await db()
    .update(practice)
    .set(patch)
    .where(and(eq(practice.id, id), eq(practice.userId, userId)))
    .returning();
  queueCalendarSync(userId);
  return row ?? null;
}

export async function completeSession(
  userId: string,
  id: string,
  opts: { focusSeconds?: number; note?: string; mood?: number } = {},
) {
  const [row] = await db()
    .update(practice)
    .set({
      status: "done",
      doneAt: new Date(),
      ...(opts.focusSeconds ? { focusSeconds: opts.focusSeconds } : {}),
      ...(opts.note ? { note: opts.note } : {}),
      ...(opts.mood ? { mood: opts.mood } : {}),
    })
    .where(and(eq(practice.id, id), eq(practice.userId, userId), sql`${practice.status} <> 'done'`))
    .returning();
  if (!row) return null;
  const minutes = Math.max(row.minutes, Math.round((opts.focusSeconds ?? 0) / 60));
  const reward = await awardXp(userId, "session", XP.session + minutes * XP.perMinute, row.title);
  // A milestone is reached when every session of its week is done.
  const weekLeft = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(practice)
    .where(and(eq(practice.goalId, row.goalId), eq(practice.week, row.week), sql`${practice.status} <> 'done'`));
  let milestoneDone: string | null = null;
  if ((weekLeft[0]?.n ?? 1) === 0) {
    const [m] = await db()
      .update(milestone)
      .set({ done: true })
      .where(and(eq(milestone.goalId, row.goalId), eq(milestone.week, row.week)))
      .returning();
    milestoneDone = m?.title ?? null;
  }
  queueCalendarSync(userId);
  return { session: row, reward, milestoneDone };
}

export async function deleteSession(userId: string, id: string) {
  await db().delete(practice).where(and(eq(practice.id, id), eq(practice.userId, userId)));
  queueCalendarSync(userId);
}

export async function addSession(
  userId: string,
  input: { goalId: string; date: string; start: string; minutes: number; title: string; detail?: string },
) {
  const [g] = await db().select().from(goal).where(and(eq(goal.id, input.goalId), eq(goal.userId, userId)));
  if (!g) return null;
  const week = Math.max(1, Math.floor((new Date(input.date).getTime() - new Date(weekStart(g.startDate)).getTime()) / 604_800_000) + 1);
  const [row] = await db()
    .insert(practice)
    .values({
      id: newId("ps"),
      userId,
      goalId: g.id,
      week,
      date: input.date,
      start: input.start,
      minutes: input.minutes,
      title: input.title,
      detail: input.detail ?? "",
      steps: [{ title: input.title, minutes: input.minutes }],
    })
    .returning();
  queueCalendarSync(userId);
  return row ?? null;
}

/* ------------------------------------------------------------------ Habits */

export async function habitsWithLogs(userId: string, days = 84) {
  const from = addDays(isoDate(), -days);
  const [hs, logs] = await Promise.all([
    db()
      .select()
      .from(habit)
      .where(and(eq(habit.userId, userId), eq(habit.archived, false)))
      .orderBy(asc(habit.createdAt)),
    db()
      .select({ habitId: habitLog.habitId, date: habitLog.date })
      .from(habitLog)
      .innerJoin(habit, eq(habit.id, habitLog.habitId))
      .where(and(eq(habit.userId, userId), gte(habitLog.date, from))),
  ]);
  return hs.map((h) => ({ ...h, days: logs.filter((l) => l.habitId === h.id).map((l) => l.date) }));
}

export type HabitWithDays = Awaited<ReturnType<typeof habitsWithLogs>>[number];

export async function toggleHabit(userId: string, habitId: string, date = isoDate()) {
  const [h] = await db().select().from(habit).where(and(eq(habit.id, habitId), eq(habit.userId, userId)));
  if (!h) return null;
  const deleted = await db()
    .delete(habitLog)
    .where(and(eq(habitLog.habitId, habitId), eq(habitLog.date, date)))
    .returning();
  if (deleted.length) {
    await awardXp(userId, "habit-undo", -XP.habit, h.title);
    return { done: false, reward: null };
  }
  await db().insert(habitLog).values({ habitId, date }).onConflictDoNothing();
  const reward = await awardXp(userId, "habit", XP.habit, h.title);
  return { done: true, reward };
}

export async function createHabit(
  userId: string,
  input: { title: string; emoji?: string; perWeek?: number; goalId?: string | null; color?: string },
) {
  const [row] = await db()
    .insert(habit)
    .values({
      id: newId("hb"),
      userId,
      title: input.title.slice(0, 80),
      emoji: input.emoji || "✅",
      perWeek: Math.min(7, Math.max(1, input.perWeek ?? 7)),
      goalId: input.goalId ?? null,
      color: input.color ?? "#EE6A35",
    })
    .returning();
  return row!;
}

export async function deleteHabit(userId: string, habitId: string) {
  await db().delete(habit).where(and(eq(habit.id, habitId), eq(habit.userId, userId)));
}

/* ------------------------------------------------------------------ Skills (kanban) */

export async function moveSkill(userId: string, skillId: string, stage: "todo" | "practicing" | "mastered") {
  const [row] = await db()
    .update(skill)
    .set({ stage })
    .where(and(eq(skill.id, skillId), eq(skill.userId, userId)))
    .returning();
  if (row && stage === "mastered") await awardXp(userId, "skill", 25, row.title);
  return row ?? null;
}

/* ------------------------------------------------------------------ Dashboard and stats */

export async function dashboard(userId: string) {
  const today = isoDate();
  const weekFrom = weekStart(today);
  // One round of parallel queries: the database is a network hop away.
  const [[p], goals, counts, upcoming, thisWeek, habits, days] = await Promise.all([
    db().select().from(profile).where(eq(profile.userId, userId)),
    goalsOf(userId),
    db()
      .select({
        goalId: practice.goalId,
        total: sql<number>`count(*)::int`,
        done: sql<number>`count(*) filter (where ${practice.status} = 'done')::int`,
      })
      .from(practice)
      .where(eq(practice.userId, userId))
      .groupBy(practice.goalId),
    sessionsBetween(userId, addDays(today, -1), addDays(today, 14)),
    sessionsBetween(userId, weekFrom, addDays(weekFrom, 6)),
    habitsWithLogs(userId, 42),
    activeDays(userId),
  ]);
  const todays = upcoming.filter((r) => r.s.date === today);
  const next = upcoming.find((r) => r.s.status === "planned" && (r.s.date > today || r.s.date === today));
  const byGoal = new Map(counts.map((c) => [c.goalId, c]));
  const goalProgress = goals.map((g) => ({ goal: g, total: byGoal.get(g.id)?.total ?? 0, done: byGoal.get(g.id)?.done ?? 0 }));
  return {
    profile: p!,
    level: levelFor(p?.xp ?? 0),
    streak: streakFrom(days),
    goals: goalProgress,
    today: todays,
    next: next ?? null,
    week: {
      planned: thisWeek.length,
      done: thisWeek.filter((r) => r.s.status === "done").length,
      minutes: thisWeek.filter((r) => r.s.status === "done").reduce((a, r) => a + r.s.minutes, 0),
    },
    habits,
  };
}

export async function stats(userId: string) {
  const today = isoDate();
  const from = addDays(weekStart(today), -7 * 11);
  const [rows, daysSet, [p], recentXp] = await Promise.all([
    db()
      .select({ s: practice, hobby: goal.hobby, color: goal.color })
      .from(practice)
      .innerJoin(goal, eq(goal.id, practice.goalId))
      .where(and(eq(practice.userId, userId), gte(practice.date, addDays(today, -140)))),
    activeDays(userId, 140),
    db().select({ xp: profile.xp }).from(profile).where(eq(profile.userId, userId)),
    db().select().from(xpEvent).where(eq(xpEvent.userId, userId)).orderBy(desc(xpEvent.at)).limit(12),
  ]);
  const weeks: { week: string; minutes: number; sessions: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const ws = addDays(from, i * 7);
    const we = addDays(ws, 6);
    const done = rows.filter((r) => r.s.status === "done" && r.s.date >= ws && r.s.date <= we);
    weeks.push({ week: ws, minutes: done.reduce((a, r) => a + r.s.minutes, 0), sessions: done.length });
  }
  const past = rows.filter((r) => r.s.date <= today);
  const done = past.filter((r) => r.s.status === "done");
  const byHobby = new Map<string, { hobby: string; color: string; minutes: number }>();
  for (const r of done) {
    const e = byHobby.get(r.hobby) ?? { hobby: r.hobby, color: r.color, minutes: 0 };
    e.minutes += r.s.minutes;
    byHobby.set(r.hobby, e);
  }
  return {
    weeks,
    completion: past.length ? done.length / past.length : 0,
    totalMinutes: done.reduce((a, r) => a + r.s.minutes, 0),
    sessionsDone: done.length,
    byHobby: [...byHobby.values()].sort((a, b) => b.minutes - a.minutes),
    days: [...daysSet],
    streak: streakFrom(daysSet),
    level: levelFor(p?.xp ?? 0),
    xp: p?.xp ?? 0,
    recentXp,
  };
}

/** Real accounts that chose to be on the board, plus the person looking (a demo account sees itself too). */
export async function leaderboard(limit = 20, viewerId?: string) {
  const visible = and(eq(profile.showOnLeaderboard, true), eq(user.isDemo, false));
  return db()
    .select({ id: user.id, name: user.name, image: user.image, xp: profile.xp, color: profile.avatarColor })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(viewerId ? or(visible, eq(user.id, viewerId)) : visible)
    .orderBy(desc(profile.xp))
    .limit(limit);
}

export async function updateProfile(
  userId: string,
  patch: Partial<{
    freeSlots: FreeSlot[];
    sessionMinutes: number;
    timezone: string;
    showOnLeaderboard: boolean;
    assistantLearning: boolean;
    learningNoticeSeen: boolean;
    lang: string;
    city: string;
    toursSeen: string[];
  }>,
) {
  await db().update(profile).set(patch).where(eq(profile.userId, userId));
}

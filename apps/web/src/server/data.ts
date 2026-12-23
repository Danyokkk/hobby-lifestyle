import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, gt, gte, lt, lte, or, sql } from "drizzle-orm";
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
  googleLink,
  type NotifyPrefs,
} from "@hobby/db";
import { addDays, daysBetween, isoDate, parseIso, publicName, timeToMinutes, weekStart } from "@/lib/utils";
import type { GoalInput, PlanDraft, ScheduledSession } from "./planner";
import { schedule, steps, weeksBetween } from "./planner";
import { pastToday } from "./planner/answers";
import { queueCalendarSync } from "./google/queue";
import { goalIcon, habitIcon } from "@/lib/icons";
import { userClock } from "./clock";
import { profileRow } from "./profile";
import { track } from "./analytics";
import { rescheduleMissed } from "./reschedule";
import { notify } from "./notify";
import { RU } from "@/lib/i18n";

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
  if (next.level > prev) await notify(userId, { kind: "achievement", key: `level-${next.level}`, href: "/stats", data: { type: "level", level: next.level } });
  return { xp: after?.xp ?? 0, level: next.level, levelUp: next.level > prev, points };
}

/** How far back a streak is counted: two years, the same everywhere, so every screen shows the same number. */
const STREAK_WINDOW = 730;

/** Days (ISO) with any practice done or habit ticked. Read once per page (the header and the page both need it). */
export const activeDays = cache(async (userId: string, today: string): Promise<Set<string>> => {
  const from = addDays(today, -STREAK_WINDOW);
  const [done, ticks] = await Promise.all([
    db()
      .selectDistinct({ date: practice.date })
      .from(practice)
      .where(and(eq(practice.userId, userId), eq(practice.status, "done"), gte(practice.date, from))),
    db()
      .selectDistinct({ date: habitLog.date })
      .from(habitLog)
      .innerJoin(habit, eq(habit.id, habitLog.habitId))
      .where(and(eq(habit.userId, userId), gte(habitLog.date, from))),
  ]);
  return new Set([...done.map((d) => d.date), ...ticks.map((t) => t.date)]);
});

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

/** Sessions planned and done per goal, in one query. */
export async function goalCounts(userId: string) {
  const rows = await db()
    .select({ goalId: practice.goalId, total: sql<number>`count(*)::int`, done: sql<number>`count(*) filter (where ${practice.status} = 'done')::int` })
    .from(practice)
    .where(eq(practice.userId, userId))
    .groupBy(practice.goalId);
  return new Map(rows.map((r) => [r.goalId, { total: r.total, done: r.done }]));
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
  const clock = await userClock(userId);
  const start = input.startDate ?? clock.date;
  const weeks = weeksBetween(start, input.deadline);
  const style = hobbyStyle(input.hobby);
  const goalId = newId("goal");
  // Times other goals already use, so the new plan never lands on top of them.
  const from = start < clock.date ? clock.date : start;
  const [planned, [prof]] = await Promise.all([
    db()
      .select({ date: practice.date, start: practice.start, minutes: practice.minutes })
      .from(practice)
      .where(and(eq(practice.userId, userId), eq(practice.status, "planned"), gte(practice.date, from))),
    db().select({ tz: profile.timezone }).from(profile).where(eq(profile.userId, userId)),
  ]);
  // And everything already in their Google Calendar (work, classes, plans), when it is connected.
  const google = await import("./google/sync")
    .then((m) => m.googleBusy(userId, from, input.deadline, prof?.tz || "UTC"))
    .catch((err) => {
      console.warn("[plan] Google busy times unavailable:", err instanceof Error ? err.message : err);
      return [];
    });
  const busy = [...planned, ...google, pastToday(clock.date, clock.minutes)];
  const scheduled: ScheduledSession[] = schedule(draft, input, start, busy, clock.date);
  await db().transaction(async (tx) => {
    await tx.insert(goal).values({
      id: goalId,
      userId,
      hobby: style.name === input.hobby ? style.name : input.hobby,
      emoji: goalIcon(input.hobby, style.icon),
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
          emoji: habitIcon(h.emoji, h.title),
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
  // The coach's library of free courses and tutorials fills in the background (the plan is already saved).
  void import("./coach/library").then((m) => m.ensureLibrary(goalId)).catch(() => {});
  const first = scheduled[0];
  return { goalId, sessions: scheduled.length, weeks, first: first ? { date: first.date, start: first.start } : null };
}

export async function archiveGoal(userId: string, goalId: string) {
  await db()
    .update(goal)
    .set({ status: "archived" })
    .where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  queueCalendarSync(userId);
}

/** Archived by mistake, or picked up again: the plan and its sessions come back. */
export async function restoreGoal(userId: string, goalId: string) {
  await db()
    .update(goal)
    .set({ status: "active" })
    .where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  queueCalendarSync(userId);
}

export async function deleteGoal(userId: string, goalId: string) {
  await db().delete(goal).where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  await calendarNeedsFullRead(userId);
  queueCalendarSync(userId);
}

/**
 * A hard delete changes nothing in Google, so the next sync's incremental read would never see the
 * events left behind. Forget the sync position: the next sync reads the whole Hobby Lifestyle
 * calendar and removes every event whose session no longer exists.
 */
async function calendarNeedsFullRead(userId: string) {
  await db().update(googleLink).set({ syncToken: "" }).where(eq(googleLink.userId, userId));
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

/** The goal's library of free tutorials (checked links only) and its length, for the lesson's Tutorials panel. */
export async function goalLibrary(userId: string, goalId: string) {
  const [g] = await db()
    .select({ library: goal.library, weeks: goal.weeks })
    .from(goal)
    .where(and(eq(goal.id, goalId), eq(goal.userId, userId)));
  return { library: (g?.library ?? []).filter((x) => x.url), weeks: g?.weeks ?? 1 };
}

export async function updateSession(
  userId: string,
  id: string,
  patch: Partial<Pick<Practice, "date" | "start" | "minutes" | "title" | "detail" | "note" | "status">>,
) {
  // A moved lesson gets its 15-minute reminder again at the new time.
  const moved = patch.date !== undefined || patch.start !== undefined;
  const [row] = await db()
    .update(practice)
    .set({ ...patch, ...(moved ? { remindedAt: null } : {}) })
    .where(and(eq(practice.id, id), eq(practice.userId, userId)))
    .returning();
  queueCalendarSync(userId);
  return row ?? null;
}

export async function completeSession(
  userId: string,
  id: string,
  opts: { focusSeconds?: number; note?: string; mood?: number; minutes?: number } = {},
) {
  const [row] = await db()
    .update(practice)
    .set({
      status: "done",
      doneAt: new Date(),
      // The 10-minute version of a longer lesson counts as 10 minutes, never as more than was planned.
      ...(opts.minutes ? { minutes: sql`least(${practice.minutes}, ${opts.minutes}::int)` } : {}),
      ...(opts.focusSeconds ? { focusSeconds: opts.focusSeconds } : {}),
      ...(opts.note ? { note: opts.note } : {}),
      ...(opts.mood ? { mood: opts.mood } : {}),
    })
    .where(and(eq(practice.id, id), eq(practice.userId, userId), sql`${practice.status} <> 'done'`))
    .returning();
  if (!row) return null;
  track("session_completed", { minutes: row.minutes, focus: Math.round((row.focusSeconds ?? 0) / 60), moved: Boolean(row.movedFrom) });
  const reward = await awardXp(userId, "session", sessionXp(row), row.title);
  // A milestone is reached when every session of its week is done (a skipped one does not hold it back).
  const weekLeft = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(practice)
    .where(and(eq(practice.goalId, row.goalId), eq(practice.week, row.week), eq(practice.status, "planned")));
  let milestoneDone: string | null = null;
  if ((weekLeft[0]?.n ?? 1) === 0) {
    const [m] = await db()
      .update(milestone)
      .set({ done: true })
      .where(and(eq(milestone.goalId, row.goalId), eq(milestone.week, row.week)))
      .returning();
    milestoneDone = m?.title ?? null;
    if (m) await notify(userId, { kind: "achievement", key: `milestone-${m.id}`, href: `/goals/${row.goalId}`, data: { type: "milestone", title: m.title } });
  }
  // A streak worth celebrating (3, 7, 14, 30 days...): once per run.
  const today = (await userClock(userId)).date;
  const streak = streakFrom(await activeDays(userId, today), today).current;
  if (STREAK_MARKS.includes(streak))
    await notify(userId, { kind: "achievement", key: `streak-${streak}-${addDays(today, -streak + 1)}`, href: "/stats", data: { type: "streak", days: streak } });
  queueCalendarSync(userId);
  return { session: row, reward, milestoneDone };
}

const STREAK_MARKS = [3, 7, 14, 30, 50, 100, 200, 365];

/** XP for a finished session: a base plus a point a minute, at most 4 hours' worth. */
function sessionXp(row: Pick<Practice, "minutes" | "focusSeconds">) {
  const minutes = Math.min(240, Math.max(row.minutes, Math.round((row.focusSeconds ?? 0) / 60)));
  return XP.session + minutes * XP.perMinute;
}

/** Skip a session that is still planned (a finished one stays finished). */
export async function skipSession(userId: string, id: string) {
  const [row] = await db()
    .update(practice)
    .set({ status: "skipped" })
    .where(and(eq(practice.id, id), eq(practice.userId, userId), eq(practice.status, "planned")))
    .returning();
  if (row) {
    queueCalendarSync(userId);
    track("session_skipped", { moved: Boolean(row.movedFrom) });
  }
  return row ?? null;
}

/** Back to planned. Undoing a finished session also takes back its XP and its week's milestone. */
export async function reopenSession(userId: string, id: string) {
  const [before] = await db().select().from(practice).where(and(eq(practice.id, id), eq(practice.userId, userId)));
  if (!before || before.status === "planned") return before ?? null;
  const [row] = await db()
    .update(practice)
    .set({ status: "planned", doneAt: null })
    .where(and(eq(practice.id, id), eq(practice.userId, userId), eq(practice.status, before.status)))
    .returning();
  if (!row) return null;
  if (before.status === "done") {
    await awardXp(userId, "session-undo", -sessionXp(before), before.title);
    await db().update(milestone).set({ done: false }).where(and(eq(milestone.goalId, row.goalId), eq(milestone.week, row.week)));
  }
  queueCalendarSync(userId);
  return row;
}

export async function deleteSession(userId: string, id: string) {
  await db().delete(practice).where(and(eq(practice.id, id), eq(practice.userId, userId)));
  await calendarNeedsFullRead(userId);
  queueCalendarSync(userId);
}

/**
 * The person's active goal for a hobby, matched by name in English or Russian ("Fencing" / «фехтование»),
 * or a simple new goal for it (no lesson plan) so a session or reminder from an AI app always has a home.
 */
export async function goalForHobby(userId: string, hobby: string): Promise<{ id: string; hobby: string; created: boolean }> {
  const name = hobby.trim().replace(/\s+/g, " ").slice(0, 40);
  const want = name.toLowerCase();
  const english = Object.keys(RU).find((k) => RU[k]!.toLowerCase() === want);
  const same = (h: string) => [h, RU[h] ?? ""].some((x) => x.toLowerCase() === want) || (english !== undefined && h.toLowerCase() === english.toLowerCase());
  const active = await db().select({ id: goal.id, hobby: goal.hobby }).from(goal).where(and(eq(goal.userId, userId), eq(goal.status, "active")));
  const found = active.find((g) => same(g.hobby));
  if (found) return { ...found, created: false };
  const clock = await userClock(userId);
  const display = name.charAt(0).toUpperCase() + name.slice(1);
  const style = hobbyStyle(display);
  const id = newId("goal");
  await db()
    .insert(goal)
    .values({
      id,
      userId,
      hobby: display,
      emoji: goalIcon(display, style.icon),
      color: style.color,
      target: /[а-яё]/i.test(display) ? `Регулярно заниматься: ${display.toLowerCase()}` : `Practise ${display.toLowerCase()} regularly`,
      level: "Beginner",
      startDate: clock.date,
      deadline: addDays(clock.date, 84),
      weeks: 12,
      summary: "",
      source: "imported",
    });
  return { id, hobby: display, created: true };
}

export async function addSession(
  userId: string,
  input: { goalId: string; date: string; start: string; minutes: number; title: string; detail?: string; steps?: { title: string; minutes: number; tip?: string }[] },
  via: "quick" | "coach" | "ten" | "manual" = "manual",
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
      steps: input.steps?.length ? input.steps : [{ title: input.title, minutes: input.minutes }],
    })
    .returning();
  queueCalendarSync(userId);
  track("session_planned", { count: 1, via });
  return row ?? null;
}

/* ------------------------------------------------------------------ Habits */

export async function habitsWithLogs(userId: string, days = 84, today = isoDate()) {
  const from = addDays(today, -days);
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

export async function toggleHabit(userId: string, habitId: string, day?: string) {
  const date = day ?? (await userClock(userId)).date;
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
      emoji: habitIcon(input.emoji, input.title),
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

/** One short, data-driven nudge on Today, with the action that resolves it. Texts are English keys for t(). */
export type CoachNote = {
  id: string;
  kind: "streak" | "missed" | "pace" | "ahead" | "calendar" | "rhythm";
  text: string;
  vars: Record<string, string | number>;
  /** Translate this var (a hobby name) in the client. */
  hobbyVar?: string;
  /** 0 = Monday … 6 = Sunday: the client names it in the app's language as {day}. */
  weekday?: number;
  action?: { label: string; href?: string; ask?: string };
};

export async function dashboard(userId: string) {
  // "Today" is the person's own day, and anything they missed has already found a new slot.
  const clock = await userClock(userId);
  const today = clock.date;
  await rescheduleMissed(userId).catch((err: unknown) => console.warn("[reschedule]", err instanceof Error ? err.message : err));
  const weekFrom = weekStart(today);
  // One round of parallel queries: the database is a network hop away.
  const from = [weekFrom, addDays(today, -1)].sort()[0]!;
  const [p, goals, counts, nearby, habits, days, doneDates, calendar] = await Promise.all([
    profileRow(userId),
    goalsOf(userId),
    db()
      .select({
        goalId: practice.goalId,
        total: sql<number>`count(*)::int`,
        done: sql<number>`count(*) filter (where ${practice.status} = 'done')::int`,
        missed: sql<number>`count(*) filter (where ${and(eq(practice.status, "planned"), gte(practice.date, addDays(today, -14)), lt(practice.date, today))})::int`,
      })
      .from(practice)
      .where(eq(practice.userId, userId))
      .groupBy(practice.goalId),
    sessionsBetween(userId, from, addDays(today, 14)),
    habitsWithLogs(userId, 42, today),
    activeDays(userId, today),
    db()
      .select({ date: practice.date })
      .from(practice)
      .where(and(eq(practice.userId, userId), eq(practice.status, "done"), gte(practice.date, addDays(today, -90)))),
    import("./google/sync").then((m) => m.hasCalendarAccess(userId)).catch(() => false),
  ]);
  const upcoming = nearby.filter((r) => r.s.date >= addDays(today, -1));
  const thisWeek = nearby.filter((r) => r.s.date >= weekFrom && r.s.date <= addDays(weekFrom, 6));
  const todays = upcoming.filter((r) => r.s.date === today);
  const next = upcoming.find((r) => r.s.status === "planned" && (r.s.date > today || r.s.date === today));
  const byGoal = new Map(counts.map((c) => [c.goalId, c]));
  const goalProgress = goals.map((g) => {
    const total = byGoal.get(g.id)?.total ?? 0;
    const done = byGoal.get(g.id)?.done ?? 0;
    const timeFrac = Math.max(0, Math.min(1, daysBetween(g.startDate, today) / Math.max(1, g.weeks * 7)));
    return {
      goal: g,
      total,
      done,
      missed: byGoal.get(g.id)?.missed ?? 0,
      /** Share of the plan's time already gone, to compare with the share done. */
      timeFrac,
      next: upcoming.find((r) => r.s.goalId === g.id && r.s.status === "planned" && r.s.date >= today)?.s ?? null,
    };
  });
  const streak = streakFrom(days, today);
  const lastActive = [...days].sort().at(-1) ?? null;
  // Sessions that moved themselves to a new slot in the last day and a half: Today says where they went.
  const moved = upcoming.filter((r) => r.s.status === "planned" && r.s.movedFrom && r.s.movedAt && Date.now() - r.s.movedAt.getTime() < 36 * 3600_000);
  const upNext = upcoming.filter((r) => r.s.status === "planned" && (r.s.date > today || (r.s.date === today && timeToMinutes(r.s.start) >= clock.minutes - r.s.minutes)));

  // The coach's notes: what matters most right now, most urgent first.
  const notes: CoachNote[] = [];
  const laterToday = todays.find((r) => r.s.status === "planned");
  if (streak.current > 0 && !streak.today) {
    notes.push(
      laterToday
        ? { id: "streak", kind: "streak", text: "{title} today, and it is {n} days in a row and counting", vars: { title: laterToday.s.title, n: streak.current }, action: { label: "Start", href: `/lesson/${laterToday.s.id}` } }
        : { id: "streak", kind: "streak", text: "{n} days in a row: one session today keeps it going", vars: { n: streak.current }, action: { label: "10-minute plan", ask: "Give me a 10-minute session I can do today" } },
    );
  }
  const worst = [...goalProgress].sort((a, b) => b.missed - a.missed)[0];
  if (worst && worst.missed > 0) {
    notes.push({ id: `missed-${worst.goal.id}`, kind: "missed", text: worst.missed === 1 ? "1 missed {hobby} session in the last two weeks" : "{n} missed {hobby} sessions in the last two weeks", vars: { n: worst.missed, hobby: worst.goal.hobby }, hobbyVar: "hobby", action: { label: "Catch up", ask: "Fit my missed {hobby} sessions into the next few days" } });
  }
  for (const gp of goalProgress) {
    if (!gp.total || gp.timeFrac < 0.1) continue;
    const doneFrac = gp.done / gp.total;
    if (gp.timeFrac - doneFrac > 0.15)
      notes.push({ id: `pace-${gp.goal.id}`, kind: "pace", text: "{hobby} is behind pace: {done}% done, {time}% of the time gone", vars: { hobby: gp.goal.hobby, done: Math.round(doneFrac * 100), time: Math.round(gp.timeFrac * 100) }, hobbyVar: "hobby", action: { label: "Open plan", href: `/goals/${gp.goal.id}` } });
  }
  if (!calendar && goals.length)
    notes.push({ id: "calendar", kind: "calendar", text: "Connect Google Calendar so sessions fit around your timetable", vars: {}, action: { label: "Connect", href: "/connections" } });
  const ahead = goalProgress.find((gp) => gp.total && gp.done / gp.total >= gp.timeFrac && gp.done > 0 && gp.missed === 0);
  if (ahead) notes.push({ id: `ahead-${ahead.goal.id}`, kind: "ahead", text: "{hobby} is on track: {done} of {total} sessions done", vars: { hobby: ahead.goal.hobby, done: ahead.done, total: ahead.total }, hobbyVar: "hobby" });
  if (doneDates.length >= 4) {
    const count = [0, 0, 0, 0, 0, 0, 0];
    for (const d of doneDates) count[(parseIso(d.date).getDay() + 6) % 7]!++;
    const best = count.indexOf(Math.max(...count));
    notes.push({ id: "rhythm", kind: "rhythm", text: "You practise most on {day}", vars: {}, weekday: best });
  }

  return {
    date: today,
    nowMinutes: clock.minutes,
    moved,
    upNext: upNext.slice(0, 5),
    profile: p!,
    level: levelFor(p?.xp ?? 0),
    streak,
    away: lastActive !== null && daysBetween(lastActive, today) > 14,
    goals: goalProgress,
    today: todays,
    next: next ?? null,
    weekRows: thisWeek,
    week: {
      planned: thisWeek.length,
      done: thisWeek.filter((r) => r.s.status === "done").length,
      minutes: thisWeek.filter((r) => r.s.status === "done").reduce((a, r) => a + r.s.minutes, 0),
    },
    notes: notes.slice(0, 3),
    calendar,
    habits,
  };
}

export async function stats(userId: string) {
  const today = (await userClock(userId)).date;
  const from = addDays(weekStart(today), -7 * 11);
  const [rows, daysSet, p, recentXp] = await Promise.all([
    db()
      .select({ s: practice, hobby: goal.hobby, color: goal.color })
      .from(practice)
      .innerJoin(goal, eq(goal.id, practice.goalId))
      .where(and(eq(practice.userId, userId), gte(practice.date, addDays(today, -140)))),
    activeDays(userId, today),
    profileRow(userId),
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
    // The heatmap draws the last 20 weeks; the streak above looks back further.
    days: [...daysSet].filter((d) => d >= addDays(today, -140)),
    streak: streakFrom(daysSet, today),
    level: levelFor(p?.xp ?? 0),
    xp: p?.xp ?? 0,
    recentXp,
  };
}

/**
 * Real accounts that chose to be on the board and have earned something, plus the person looking (a demo
 * account sees itself too). Anyone can open a demo and read this page, so other people appear as a first name
 * and an initial, without their photo: what Settings promises ("your name and XP, nothing else").
 */
export async function leaderboard(limit = 20, viewerId?: string) {
  const visible = and(eq(profile.showOnLeaderboard, true), eq(user.isDemo, false), gt(profile.xp, 0));
  const rows = await db()
    .select({ id: user.id, name: user.name, image: user.image, xp: profile.xp, color: profile.avatarColor })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(viewerId ? or(visible, eq(user.id, viewerId)) : visible)
    .orderBy(desc(profile.xp))
    .limit(limit);
  return rows.map((r) => (r.id === viewerId ? r : { ...r, name: publicName(r.name), image: null }));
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
    notifyPrefs: NotifyPrefs;
  }>,
) {
  await db().update(profile).set(patch).where(eq(profile.userId, userId));
}

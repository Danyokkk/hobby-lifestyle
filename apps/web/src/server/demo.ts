import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { XP } from "@hobby/config";
import { db, goal, habit, habitLog, milestone, newId, practice, profile, skill, user, xpEvent } from "@hobby/db";
import type { Lang } from "@/lib/i18n";
import { addDays, weekStart } from "@/lib/utils";
import { userClock } from "./clock";
import { builtinDraft, steps, type GoalInput } from "./planner";

/**
 * Fills a fresh demo account with three weeks of believable history (sessions done and skipped,
 * habit ticks, a streak, XP) plus the weeks ahead, so every screen has something to show. In the visitor's
 * language; hobby names stay in English in the database (every page translates them).
 */
export async function seedDemo(userId: string, lang: Lang = "en") {
  const say = (en: string, ru: string) => (lang === "ru" ? ru : en);
  // The visitor's own day (from their device), not the server's UTC day.
  const today = (await userClock(userId)).date;
  const start = addDays(weekStart(today), -14);
  const input: GoalInput = {
    hobby: "Guitar",
    target: say("Play 5 songs around a campfire", "Сыграть 5 песен у костра"),
    level: "Beginner",
    deadline: addDays(start, 8 * 7 - 1),
    minutes: 30,
    perWeek: 3,
    freeSlots: [
      { day: 0, start: "19:00", end: "21:00" },
      { day: 2, start: "19:00", end: "21:00" },
      { day: 5, start: "10:30", end: "12:00" },
    ],
    startDate: start,
  };
  const draft = builtinDraft(input, 8, lang);
  const goalId = newId("goal");
  const days = [0, 2, 5];
  const rows: (typeof practice.$inferInsert)[] = [];
  for (const w of draft.weeks) {
    w.sessions.forEach((s, i) => {
      const date = addDays(start, (w.week - 1) * 7 + days[i % days.length]!);
      const past = date < today;
      const skipped = past && w.week === 2 && i === 1;
      rows.push({
        id: newId("ps"),
        userId,
        goalId,
        week: w.week,
        date,
        start: days[i % days.length] === 5 ? "10:30" : "19:00",
        minutes: 30,
        title: s.title,
        detail: s.detail,
        steps: steps(s),
        resources: s.resources,
        status: past ? (skipped ? "skipped" : "done") : "planned",
        doneAt: past && !skipped ? new Date(date + "T20:00:00") : null,
        focusSeconds: past && !skipped ? 30 * 60 : 0,
      });
    });
  }
  // One recent session was missed: on the first visit it moves itself to the next free slot, so the demo
  // shows how a missed session is handled (calmly, no "missed" pile).
  const lastDone = [...rows].reverse().find((r) => r.status === "done");
  if (lastDone) Object.assign(lastDone, { status: "planned", doneAt: null, focusSeconds: 0 });
  // What a real person writes after a lesson: the lesson screen's live comments pick these up.
  const finished = rows.filter((r) => r.status === "done").reverse();
  if (finished[0]) Object.assign(finished[0], { note: say("The change from G to C is still slow, and the B string buzzes.", "Переход с G на C пока медленный, и вторая струна дребезжит."), mood: 3, focusSeconds: 19 * 60 });
  if (finished[1]) Object.assign(finished[1], { note: say("Fun one: strumming felt easier today.", "Было весело: бой сегодня давался легче."), mood: 4 });
  // Always a lesson today, so "Next up" and the Today list are never empty in a demo.
  if (!rows.some((r) => r.date === today)) {
    const next = rows.find((r) => r.status === "planned" && r.date > today);
    if (next) {
      next.date = today;
      next.start = "18:30";
    }
  }
  // AI-written plans often carry a long tutorial title with no kind or source; the demo shows one too,
  // so the layout is always exercised with the real worst case (a checked link, never an invented one).
  const todays = rows.find((r) => r.date === today && r.goalId === goalId);
  if (todays) {
    todays.resources = [
      ...(todays.resources ?? []),
      { title: "JustinGuitar Beginner Guitar Course, Grade 1: your first chords, strumming patterns and changing chords without looking", url: "https://www.justinguitar.com/classes/beginner-guitar-course-grade-one", kind: "", source: "" },
    ];
  }
  // Two hobbies make the stats and calendar livelier.
  const runId = newId("goal");
  const runTarget = say("Run 5 km without stopping", "Пробежать 5 км без остановки");
  const runDraft = builtinDraft({ ...input, hobby: "Running", target: runTarget, perWeek: 2, minutes: 25 }, 8, lang);
  for (const w of runDraft.weeks) {
    w.sessions.forEach((s, i) => {
      const date = addDays(start, (w.week - 1) * 7 + (i === 0 ? 1 : 6));
      const past = date < today;
      rows.push({
        id: newId("ps"),
        userId,
        goalId: runId,
        week: w.week,
        date,
        start: i === 0 ? "07:15" : "09:00",
        minutes: 25,
        title: s.title,
        detail: s.detail,
        steps: steps(s),
        resources: s.resources,
        status: past ? "done" : "planned",
        doneAt: past ? new Date(date + "T08:00:00") : null,
      });
    });
  }

  const guitarHabit = say("Pick up the guitar for 5 minutes", "Взять гитару на 5 минут");
  const h1 = newId("hb");
  const h2 = newId("hb");
  const logs: { habitId: string; date: string }[] = [];
  for (let d = 1; d <= 18; d++) {
    const date = addDays(today, -d);
    logs.push({ habitId: h1, date });
    if (d % 3 !== 0) logs.push({ habitId: h2, date });
  }
  const doneCount = rows.filter((r) => r.status === "done").length;
  const xp = doneCount * (XP.session + 28) + logs.length * XP.habit + 50;

  // Sent together over one connection, in this order (rows before the rows that point at them): the visitor is
  // waiting, and a separate trip to the database for each insert adds up.
  await db().transaction(async (tx) => {
    await Promise.all([
      tx.insert(goal).values([
        { id: goalId, userId, hobby: "Guitar", emoji: "guitar", color: "#EE6A35", target: input.target, level: input.level, startDate: start, deadline: input.deadline, weeks: 8, summary: draft.summary, source: "builtin" },
        { id: runId, userId, hobby: "Running", emoji: "running", color: "#16A34A", target: runTarget, level: "Beginner", startDate: start, deadline: input.deadline, weeks: 8, summary: runDraft.summary, source: "builtin" },
      ]),
      tx.insert(milestone).values([
        ...draft.weeks.map((w) => ({ id: newId("ms"), goalId, week: w.week, title: w.milestone.title, detail: w.milestone.detail, done: addDays(start, w.week * 7) <= today })),
        ...runDraft.weeks.map((w) => ({ id: newId("ms"), goalId: runId, week: w.week, title: w.milestone.title, detail: w.milestone.detail, done: addDays(start, w.week * 7) <= today })),
      ]),
      tx.insert(practice).values(rows),
      tx.insert(skill).values(
        draft.skills.map((t, i) => ({ id: newId("sk"), userId, goalId, title: t, position: i, stage: i < 2 ? "mastered" : i < 4 ? "practicing" : "todo" })),
      ),
      tx.insert(habit).values([
        { id: h1, userId, goalId, title: guitarHabit, emoji: "guitar", color: "#EE6A35", perWeek: 7 },
        { id: h2, userId, title: say("Stretch after work", "Растяжка после работы"), emoji: "yoga", color: "#16A34A", perWeek: 5 },
      ]),
      tx.insert(habitLog).values(logs),
      tx.update(profile).set({ xp, onboarded: true, sessionMinutes: 30, freeSlots: input.freeSlots, avatarColor: "#EE6A35" }).where(eq(profile.userId, userId)),
      tx.insert(xpEvent).values([
        { id: newId("xp"), userId, kind: "session", points: XP.session + 30, label: say("Song practice", "Работа над песней") },
        { id: newId("xp"), userId, kind: "habit", points: XP.habit, label: guitarHabit },
      ]),
    ]);
  });
}

/** Demo accounts older than 7 days are removed (with everything they made). */
export async function removeOldDemos() {
  const cutoff = new Date(Date.now() - 7 * 86_400_000);
  const gone = await db()
    .delete(user)
    .where(and(eq(user.isDemo, true), lt(user.createdAt, cutoff)))
    .returning({ id: user.id });
  return gone.length;
}

export async function countDemos() {
  const [r] = await db().select({ n: sql<number>`count(*)::int` }).from(user).where(eq(user.isDemo, true));
  return r?.n ?? 0;
}

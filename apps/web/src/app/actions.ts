"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import * as data from "@/server/data";
import { logAction, logActivity, requestMeta } from "@/server/activity";

/** Server actions used by the app's client components. Each checks the session first. */

const done = () => revalidatePath("/", "layout");

const id = z.string().min(1).max(64);
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), "Not a real date");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

// Focus time is capped (4 h): XP grows with minutes, so the browser must not be able to inflate it.
const completeOpts = z
  .object({
    focusSeconds: z.number().int().min(0).max(4 * 3600).optional(),
    note: z.string().max(2000).optional(),
    mood: z.number().int().min(1).max(5).optional(),
    minutes: z.number().int().min(5).max(240).optional(),
  })
  .default({});

export async function completeSessionAction(sessionId: string, opts: { focusSeconds?: number; note?: string; mood?: number; minutes?: number } = {}) {
  const u = await requireUser();
  void logAction(u.id, "complete_session");
  const r = await data.completeSession(u.id, id.parse(sessionId), completeOpts.parse(opts));
  done();
  return r ? { reward: r.reward, milestone: r.milestoneDone } : null;
}

export async function skipSessionAction(sessionId: string) {
  const u = await requireUser();
  void logAction(u.id, "skip_session");
  await data.skipSession(u.id, id.parse(sessionId));
  done();
}

export async function reopenSessionAction(sessionId: string) {
  const u = await requireUser();
  void logAction(u.id, "reopen_session");
  await data.reopenSession(u.id, id.parse(sessionId));
  done();
}

const reschedule = z.object({
  date: isoDay,
  start: clock,
  minutes: z.number().int().min(5).max(240).optional(),
});

export async function rescheduleSessionAction(sessionId: string, input: { date: string; start: string; minutes?: number }) {
  const u = await requireUser();
  void logAction(u.id, "reschedule_session");
  const v = reschedule.parse(input);
  await data.updateSession(u.id, id.parse(sessionId), { date: v.date, start: v.start, ...(v.minutes ? { minutes: v.minutes } : {}) });
  done();
}

export async function saveNoteAction(sessionId: string, note: string) {
  const u = await requireUser();
  void logAction(u.id, "save_note");
  await data.updateSession(u.id, id.parse(sessionId), { note: z.string().parse(note).slice(0, 2000) });
  done();
}

export async function deleteSessionAction(sessionId: string) {
  const u = await requireUser();
  void logAction(u.id, "delete_session");
  await data.deleteSession(u.id, id.parse(sessionId));
  done();
}

export async function toggleHabitAction(habitId: string, date?: string) {
  const u = await requireUser();
  void logAction(u.id, "toggle_habit");
  const r = await data.toggleHabit(u.id, id.parse(habitId), date === undefined ? undefined : isoDay.parse(date));
  done();
  return r;
}

const newHabit = z.object({
  title: z.string().trim().min(1).max(80),
  emoji: z.string().max(20).optional(),
  perWeek: z.number().int().min(1).max(7).optional(),
});

export async function createHabitAction(input: { title: string; emoji?: string; perWeek?: number }) {
  const u = await requireUser();
  void logAction(u.id, "create_habit");
  const v = newHabit.safeParse(input);
  if (!v.success) return null;
  const h = await data.createHabit(u.id, v.data);
  done();
  return h;
}

export async function deleteHabitAction(habitId: string) {
  const u = await requireUser();
  void logAction(u.id, "delete_habit");
  await data.deleteHabit(u.id, id.parse(habitId));
  done();
}

export async function moveSkillAction(skillId: string, stage: "todo" | "practicing" | "mastered") {
  const u = await requireUser();
  void logAction(u.id, "move_skill");
  await data.moveSkill(u.id, id.parse(skillId), z.enum(["todo", "practicing", "mastered"]).parse(stage));
  done();
}

export async function archiveGoalAction(goalId: string) {
  const u = await requireUser();
  void logAction(u.id, "archive_goal");
  await data.archiveGoal(u.id, id.parse(goalId));
  done();
}

export async function restoreGoalAction(goalId: string) {
  const u = await requireUser();
  void logAction(u.id, "restore_goal");
  await data.restoreGoal(u.id, id.parse(goalId));
  done();
}

export async function deleteGoalAction(goalId: string) {
  const u = await requireUser();
  void logAction(u.id, "delete_goal");
  await data.deleteGoal(u.id, id.parse(goalId));
  done();
}

const validTimezone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Only the settings a person may change; strict, so the browser cannot write XP or anything else. */
const profilePatch = z
  .object({
    freeSlots: z.array(z.object({ day: z.number().int().min(0).max(6), start: clock, end: clock })).max(30),
    sessionMinutes: z.number().int().min(5).max(240),
    timezone: z.string().max(64).refine(validTimezone, "Unknown time zone"),
    showOnLeaderboard: z.boolean(),
    assistantLearning: z.boolean(),
    learningNoticeSeen: z.boolean(),
    lang: z.enum(["en", "ru"]),
    city: z.string().max(80),
  })
  .partial()
  .strict();

export async function updateProfileAction(patch: Omit<Parameters<typeof data.updateProfile>[1], "toursSeen">) {
  const u = await requireUser();
  void logAction(u.id, "update_profile");
  const v = profilePatch.parse(patch);
  if (!Object.keys(v).length) return;
  await data.updateProfile(u.id, v);
  done();
}

export async function markTourSeenAction(tourName: string) {
  const tour = z.string().regex(/^[a-z0-9-]{1,40}$/).parse(tourName);
  const u = await requireUser();
  void logAction(u.id, "mark_tour_seen");
  const { currentProfile } = await import("@/lib/session");
  const p = await currentProfile(u.id);
  if (!p.toursSeen.includes(tour)) await data.updateProfile(u.id, { toursSeen: [...p.toursSeen, tour] });
}

const quickAdd = z.object({
  goalId: z.string().min(1).max(60),
  date: isoDay.optional(),
  start: clock.optional(),
  minutes: z.number().int().min(5).max(600),
  title: z.string().trim().min(1).max(120),
});

/**
 * "Guitar tomorrow 7pm 30 min scales" from the quick-add bar, already parsed in the browser.
 * Never on top of another session: a taken time moves to the nearest free start after it. With no time,
 * it goes into the person's free time (that day, or the next free day). Returns what to undo.
 */
export async function quickAddSessionAction(input: z.infer<typeof quickAdd>) {
  const u = await requireUser();
  void logAction(u.id, "quick_add_session");
  const v = quickAdd.parse(input);
  const [{ slotContext }, { nextFreeSlot, slotNear, slotOnDay }] = await Promise.all([import("@/server/reschedule"), import("@/lib/slots")]);
  const ctx = await slotContext(u.id);
  const date = v.date && v.date >= ctx.clock.date ? v.date : ctx.clock.date;
  let slot = v.start ? slotNear({ date, start: v.start, today: ctx.clock.date, nowMinutes: ctx.clock.minutes, minutes: v.minutes, free: ctx.free, taken: ctx.taken }) : null;
  if (!v.start && v.date) slot = slotOnDay({ date, today: ctx.clock.date, nowMinutes: ctx.clock.minutes, minutes: v.minutes, free: ctx.free, taken: ctx.taken, preferStart: "18:30" });
  slot ??= nextFreeSlot({ from: date, nowMinutes: date === ctx.clock.date ? ctx.clock.minutes : 0, minutes: v.minutes, free: ctx.free, taken: ctx.taken, preferStart: v.start ?? "18:30" });
  if (!slot) return null;
  const row = await data.addSession(u.id, { goalId: v.goalId, minutes: v.minutes, title: v.title, ...slot }, "quick");
  revalidatePath("/", "layout");
  return row ? { id: row.id, date: row.date, start: row.start, moved: Boolean(v.start ? row.start !== v.start || row.date !== date : v.date && row.date !== date) } : null;
}

/**
 * "I only have 10 minutes" with nothing planned today: a ten-minute version of the goal's next lesson, added to
 * the plan for right now (so it counts), ready to open. Null when there is no active goal yet.
 */
export async function quickSessionAction(goalId?: string) {
  const u = await requireUser();
  void logAction(u.id, "quick_session");
  const { userClock } = await import("@/server/clock");
  const { quickSteps, phaseOf } = await import("@/lib/lesson");
  const { minutesToTime, addDays } = await import("@/lib/utils");
  const { currentProfile } = await import("@/lib/session");
  const { translate } = await import("@/lib/i18n");
  const [clock, goals, prof] = await Promise.all([userClock(u.id), data.goalsOf(u.id), currentProfile(u.id)]);
  const tr = (s: string, vars?: Record<string, string>) => translate(s, prof.lang, vars);
  const wanted = goalId ? id.parse(goalId) : undefined;
  const upcoming = await data.sessionsBetween(u.id, clock.date, addDays(clock.date, 21));
  const next = upcoming.find((r) => r.s.status === "planned" && (!wanted || r.s.goalId === wanted));
  const goal = goals.find((g) => g.id === (wanted ?? next?.s.goalId)) ?? goals[0];
  if (!goal) return null;
  const base = next && next.s.goalId === goal.id ? next.s : null;
  const steps = base?.steps.length
    ? quickSteps(base.steps, 10)
    : [
        { title: tr("Warm up"), minutes: 2, tip: tr("Loosen up and get set.") },
        { title: tr("{hobby}: one focused drill", { hobby: tr(goal.hobby) }), minutes: 6, tip: tr("Slow and clean beats fast and messy.") },
        { title: tr("Check: one run-through without stopping"), minutes: 1 },
        { title: tr("Note what felt hard"), minutes: 1, tip: tr("One sentence for next time.") },
      ];
  // Every arc keeps its warm-up and reflection, even squeezed.
  const arc = steps.map((s, i) => ({ ...s, phase: phaseOf(s.title, i, steps.length) }));
  const start = minutesToTime(Math.min(23 * 60 + 45, Math.ceil(clock.minutes / 5) * 5));
  const row = await data.addSession(
    u.id,
    {
      goalId: goal.id,
      date: clock.date,
      start,
      minutes: 10,
      title: base ? tr("{title} (10 min)", { title: base.title }) : tr("10 minutes of {hobby}", { hobby: tr(goal.hobby).toLowerCase() }),
      detail: base ? base.detail : tr("A short session still counts: ten minutes keep a hobby going."),
      steps: arc.map(({ title, minutes, tip }) => ({ title, minutes, ...(tip ? { tip } : {}) })),
    },
    "ten",
  );
  revalidatePath("/", "layout");
  return row ? { id: row.id } : null;
}

// The coach's proposals, applied only after the person presses Confirm. Each change is checked again here
// (the browser sends it back) and acts as the signed-in person only. The answer carries the Undo.
const coachOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), goalId: id, date: isoDay, start: clock, minutes: z.number().int().min(5).max(240), title: z.string().trim().min(1).max(120), hobby: z.string().max(40).optional(), icon: z.string().max(20).optional() }),
  z.object({ op: z.literal("move"), id, date: isoDay, start: clock, title: z.string().max(120), fromDate: isoDay, fromStart: clock }),
  z.object({ op: z.literal("skip"), id, title: z.string().max(120) }),
  z.object({ op: z.literal("done"), id, title: z.string().max(120) }),
  z.object({ op: z.literal("habit"), title: z.string().trim().min(1).max(80), icon: z.string().max(20), perWeek: z.number().int().min(1).max(7) }),
  z.object({ op: z.literal("delete"), id, title: z.string().max(120) }),
  z.object({ op: z.literal("reopen"), id, title: z.string().max(120) }),
  z.object({ op: z.literal("unhabit"), id, title: z.string().max(120) }),
]);
export type CoachOpInput = z.infer<typeof coachOp>;

export async function applyCoachOpsAction(input: unknown[]): Promise<{ applied: number; undo: CoachOpInput[] }> {
  const u = await requireUser();
  void logAction(u.id, "apply_coach_ops");
  const ops = z.array(coachOp).min(1).max(10).parse(input);
  const undo: CoachOpInput[] = [];
  for (const o of ops) {
    if (o.op === "add") {
      const r = await data.addSession(u.id, { goalId: o.goalId, date: o.date, start: o.start, minutes: o.minutes, title: o.title }, "coach");
      if (r) undo.push({ op: "delete", id: r.id, title: r.title });
    } else if (o.op === "move") {
      const r = await data.updateSession(u.id, o.id, { date: o.date, start: o.start });
      if (r) undo.push({ op: "move", id: o.id, date: o.fromDate, start: o.fromStart, title: o.title, fromDate: o.date, fromStart: o.start });
    } else if (o.op === "skip") {
      if (await data.skipSession(u.id, o.id)) undo.push({ op: "reopen", id: o.id, title: o.title });
    } else if (o.op === "done") {
      if (await data.completeSession(u.id, o.id)) undo.push({ op: "reopen", id: o.id, title: o.title });
    } else if (o.op === "habit") {
      const h = await data.createHabit(u.id, { title: o.title, emoji: o.icon, perWeek: o.perWeek });
      undo.push({ op: "unhabit", id: h.id, title: h.title });
    } else if (o.op === "delete") {
      await data.deleteSession(u.id, o.id);
    } else if (o.op === "reopen") {
      await data.reopenSession(u.id, o.id);
    } else if (o.op === "unhabit") {
      await data.deleteHabit(u.id, o.id);
    }
  }
  done();
  return { applied: ops.length, undo: undo.reverse() };
}

const channel = z.object({ app: z.boolean().optional(), push: z.boolean().optional() }).strict();
const notifyPrefs = z
  .object({ security: channel, achievement: channel, announcement: channel, coach: channel, reminder: channel })
  .partial()
  .strict();

/** Which notifications they get, in the app and as push. Security stays on in the app. */
export async function updateNotifyPrefsAction(input: z.infer<typeof notifyPrefs>) {
  const u = await requireUser();
  void logAction(u.id, "update_notify_prefs");
  const prefs = notifyPrefs.parse(input);
  prefs.security = { ...prefs.security, app: true };
  await data.updateProfile(u.id, { notifyPrefs: prefs });
  return { ok: true };
}

/** Signing out is logged before the session ends (the activity log keeps sign-ins and sign-outs). */
export async function logSignOutAction() {
  const u = await requireUser();
  logActivity(u.id, "sign_out", u.signInMethod ?? "unknown", {}, await requestMeta());
}

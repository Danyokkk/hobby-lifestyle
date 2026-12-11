"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import * as data from "@/server/data";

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
  })
  .default({});

export async function completeSessionAction(sessionId: string, opts: { focusSeconds?: number; note?: string; mood?: number } = {}) {
  const u = await requireUser();
  const r = await data.completeSession(u.id, id.parse(sessionId), completeOpts.parse(opts));
  done();
  return r ? { reward: r.reward, milestone: r.milestoneDone } : null;
}

export async function skipSessionAction(sessionId: string) {
  const u = await requireUser();
  await data.skipSession(u.id, id.parse(sessionId));
  done();
}

export async function reopenSessionAction(sessionId: string) {
  const u = await requireUser();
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
  const v = reschedule.parse(input);
  await data.updateSession(u.id, id.parse(sessionId), { date: v.date, start: v.start, ...(v.minutes ? { minutes: v.minutes } : {}) });
  done();
}

export async function saveNoteAction(sessionId: string, note: string) {
  const u = await requireUser();
  await data.updateSession(u.id, id.parse(sessionId), { note: z.string().parse(note).slice(0, 2000) });
  done();
}

export async function deleteSessionAction(sessionId: string) {
  const u = await requireUser();
  await data.deleteSession(u.id, id.parse(sessionId));
  done();
}

export async function toggleHabitAction(habitId: string, date?: string) {
  const u = await requireUser();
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
  const v = newHabit.safeParse(input);
  if (!v.success) return null;
  const h = await data.createHabit(u.id, v.data);
  done();
  return h;
}

export async function deleteHabitAction(habitId: string) {
  const u = await requireUser();
  await data.deleteHabit(u.id, id.parse(habitId));
  done();
}

export async function moveSkillAction(skillId: string, stage: "todo" | "practicing" | "mastered") {
  const u = await requireUser();
  await data.moveSkill(u.id, id.parse(skillId), z.enum(["todo", "practicing", "mastered"]).parse(stage));
  done();
}

export async function archiveGoalAction(goalId: string) {
  const u = await requireUser();
  await data.archiveGoal(u.id, id.parse(goalId));
  done();
}

export async function deleteGoalAction(goalId: string) {
  const u = await requireUser();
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
  const v = profilePatch.parse(patch);
  if (!Object.keys(v).length) return;
  await data.updateProfile(u.id, v);
  done();
}

export async function markTourSeenAction(tourName: string) {
  const tour = z.string().regex(/^[a-z0-9-]{1,40}$/).parse(tourName);
  const u = await requireUser();
  const { currentProfile } = await import("@/lib/session");
  const p = await currentProfile(u.id);
  if (!p.toursSeen.includes(tour)) await data.updateProfile(u.id, { toursSeen: [...p.toursSeen, tour] });
}

const quickAdd = z.object({
  goalId: z.string().min(1).max(60),
  date: isoDay,
  start: clock,
  minutes: z.number().int().min(5).max(600),
  title: z.string().trim().min(1).max(120),
});

/** "Guitar tomorrow 7pm 30 min scales" from the quick-add bar, already parsed in the browser. */
export async function quickAddSessionAction(input: z.infer<typeof quickAdd>) {
  const u = await requireUser();
  const v = quickAdd.parse(input);
  const row = await data.addSession(u.id, v);
  revalidatePath("/", "layout");
  return row ? { id: row.id, date: row.date, start: row.start } : null;
}

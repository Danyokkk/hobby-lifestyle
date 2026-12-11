"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import * as data from "@/server/data";

/** Server actions used by the app's client components. Each checks the session first. */

const done = () => revalidatePath("/", "layout");

export async function completeSessionAction(id: string, opts: { focusSeconds?: number; note?: string; mood?: number } = {}) {
  const u = await requireUser();
  const r = await data.completeSession(u.id, id, opts);
  done();
  return r ? { reward: r.reward, milestone: r.milestoneDone } : null;
}

export async function skipSessionAction(id: string) {
  const u = await requireUser();
  await data.updateSession(u.id, id, { status: "skipped" });
  done();
}

export async function reopenSessionAction(id: string) {
  const u = await requireUser();
  await data.updateSession(u.id, id, { status: "planned" });
  done();
}

const reschedule = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  minutes: z.number().int().min(5).max(240).optional(),
});

export async function rescheduleSessionAction(id: string, input: { date: string; start: string; minutes?: number }) {
  const u = await requireUser();
  const v = reschedule.parse(input);
  await data.updateSession(u.id, id, { date: v.date, start: v.start, ...(v.minutes ? { minutes: v.minutes } : {}) });
  done();
}

export async function saveNoteAction(id: string, note: string) {
  const u = await requireUser();
  await data.updateSession(u.id, id, { note: note.slice(0, 2000) });
  done();
}

export async function deleteSessionAction(id: string) {
  const u = await requireUser();
  await data.deleteSession(u.id, id);
  done();
}

export async function toggleHabitAction(habitId: string, date?: string) {
  const u = await requireUser();
  const r = await data.toggleHabit(u.id, habitId, date);
  done();
  return r;
}

export async function createHabitAction(input: { title: string; emoji?: string; perWeek?: number }) {
  const u = await requireUser();
  if (!input.title.trim()) return null;
  const h = await data.createHabit(u.id, input);
  done();
  return h;
}

export async function deleteHabitAction(id: string) {
  const u = await requireUser();
  await data.deleteHabit(u.id, id);
  done();
}

export async function moveSkillAction(id: string, stage: "todo" | "practicing" | "mastered") {
  const u = await requireUser();
  await data.moveSkill(u.id, id, stage);
  done();
}

export async function archiveGoalAction(id: string) {
  const u = await requireUser();
  await data.archiveGoal(u.id, id);
  done();
}

export async function deleteGoalAction(id: string) {
  const u = await requireUser();
  await data.deleteGoal(u.id, id);
  done();
}

export async function updateProfileAction(patch: Parameters<typeof data.updateProfile>[1]) {
  const u = await requireUser();
  await data.updateProfile(u.id, patch);
  done();
}

export async function markTourSeenAction(tour: string) {
  const u = await requireUser();
  const { currentProfile } = await import("@/lib/session");
  const p = await currentProfile(u.id);
  if (!p.toursSeen.includes(tour)) await data.updateProfile(u.id, { toursSeen: [...p.toursSeen, tour] });
}

const quickAdd = z.object({
  goalId: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/),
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

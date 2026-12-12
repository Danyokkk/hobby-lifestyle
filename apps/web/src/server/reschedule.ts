import "server-only";
import { and, asc, eq, gte, inArray, lt, lte } from "drizzle-orm";
import { db, goal, practice, profile } from "@hobby/db";
import { addDays } from "@/lib/utils";
import { nextFreeSlot, type Taken } from "@/lib/slots";
import { userClock } from "./clock";
import { queueCalendarSync } from "./google/queue";
import { track } from "./analytics";

/**
 * A planned session whose day has passed moves itself to the next free slot: no "missed" pile, no guilt. Only
 * the last 14 days are looked at; it runs when Today or the planner opens, and is safe to run twice (each move
 * is conditional on the session still being where it was).
 */
export async function rescheduleMissed(userId: string): Promise<number> {
  const clock = await userClock(userId);
  const missed = await db()
    .select({ id: practice.id, goalId: practice.goalId, date: practice.date, start: practice.start, minutes: practice.minutes, movedFrom: practice.movedFrom })
    .from(practice)
    .innerJoin(goal, eq(goal.id, practice.goalId))
    .where(
      and(
        eq(practice.userId, userId),
        eq(practice.status, "planned"),
        eq(goal.status, "active"),
        lt(practice.date, clock.date),
        gte(practice.date, addDays(clock.date, -14)),
      ),
    )
    .orderBy(asc(practice.date), asc(practice.start));
  if (!missed.length) return 0;

  const to = addDays(clock.date, 21);
  const [[prof], upcoming] = await Promise.all([
    db().select({ free: profile.freeSlots }).from(profile).where(eq(profile.userId, userId)),
    db()
      .select({ goalId: practice.goalId, date: practice.date, start: practice.start, minutes: practice.minutes, status: practice.status })
      .from(practice)
      .where(and(eq(practice.userId, userId), inArray(practice.status, ["planned", "done"]), gte(practice.date, clock.date), lte(practice.date, to))),
  ]);
  const google = await import("./google/sync").then((m) => m.googleBusy(userId, clock.date, to, clock.tz)).catch(() => [] as Taken[]);
  // Finished sessions keep their time too; only planned ones count for "same hobby that day".
  const taken: Taken[] = [...upcoming, ...google];
  let moved = 0;
  for (const m of missed) {
    const sameHobbyDays = new Set(upcoming.filter((u) => u.goalId === m.goalId && u.status === "planned").map((u) => u.date));
    const slot = nextFreeSlot({
      from: clock.date,
      nowMinutes: clock.minutes,
      minutes: m.minutes,
      free: prof?.free ?? [],
      taken,
      preferStart: m.start,
      avoid: sameHobbyDays,
    });
    if (!slot) continue;
    const [row] = await db()
      .update(practice)
      .set({ date: slot.date, start: slot.start, movedFrom: m.movedFrom ?? m.date, movedAt: new Date(), remindedAt: null })
      .where(and(eq(practice.id, m.id), eq(practice.userId, userId), eq(practice.status, "planned"), eq(practice.date, m.date)))
      .returning({ id: practice.id });
    if (!row) continue;
    moved++;
    const placed = { goalId: m.goalId, date: slot.date, start: slot.start, minutes: m.minutes, status: "planned" };
    upcoming.push(placed);
    taken.push(placed);
  }
  if (moved) {
    queueCalendarSync(userId);
    track("session_rescheduled", { count: moved });
    const { notify } = await import("./notify");
    await notify(userId, { kind: "coach", key: `rescheduled-${clock.date}-${moved}`, href: "/calendar?view=week", data: { type: "rescheduled", count: moved } });
  }
  return moved;
}

/** What a new or moved session has to fit around: free time, planned sessions and Google busy times. */
export async function slotContext(userId: string, days = 21) {
  const clock = await userClock(userId);
  const to = addDays(clock.date, days);
  const [[prof], rows] = await Promise.all([
    db().select({ free: profile.freeSlots, minutes: profile.sessionMinutes }).from(profile).where(eq(profile.userId, userId)),
    db()
      .select({ id: practice.id, goalId: practice.goalId, title: practice.title, date: practice.date, start: practice.start, minutes: practice.minutes, status: practice.status })
      .from(practice)
      .innerJoin(goal, eq(goal.id, practice.goalId))
      .where(and(eq(practice.userId, userId), inArray(practice.status, ["planned", "done"]), eq(goal.status, "active"), gte(practice.date, clock.date), lte(practice.date, to))),
  ]);
  const google = await import("./google/sync").then((m) => m.googleBusy(userId, clock.date, to, clock.tz)).catch(() => [] as Taken[]);
  // A session finished early still sits at its time on the calendar, so nothing new goes on top of it.
  const upcoming = rows.filter((r) => r.status === "planned");
  return { clock, free: prof?.free ?? [], sessionMinutes: prof?.minutes ?? 30, upcoming, taken: [...rows, ...google] as (Taken & { id?: string; title?: string })[] };
}

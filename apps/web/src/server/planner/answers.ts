import { z } from "zod";

/** What the first questions ask, checked the same way for visitors (/start) and accounts (/new). */
export const answersSchema = z.object({
  hobby: z.string().trim().min(1).max(40),
  target: z.string().trim().min(3).max(200),
  level: z.string().trim().min(1).max(40),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z.number().int().min(10).max(180),
  perWeek: z.number().int().min(1).max(7),
  freeSlots: z
    .array(z.object({ day: z.number().int().min(0).max(6), start: z.string(), end: z.string() }))
    .max(30)
    .default([]),
});

/** Today up to now counts as taken, so a plan made at 23:00 never starts with a session at 18:30 today. */
export function pastToday(date: string, minutesNow: number) {
  return { date, start: "00:00", minutes: Math.min(24 * 60, minutesNow + 10) };
}

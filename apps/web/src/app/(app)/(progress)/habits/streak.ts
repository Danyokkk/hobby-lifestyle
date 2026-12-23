import { addDays } from "@/lib/utils";

/** Consecutive days ending today (or yesterday, if today is not ticked yet). */
export function streakOf(days: Set<string>, today: string): number {
  let n = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

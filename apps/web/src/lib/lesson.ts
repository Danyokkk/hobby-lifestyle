/** Every lesson follows the same arc: warm up, practise, check yourself, reflect. */
export type Phase = "warmup" | "practice" | "check" | "reflect";
export const PHASES: { key: Phase; label: string }[] = [
  { key: "warmup", label: "Warm-up" },
  { key: "practice", label: "Practice" },
  { key: "check", label: "Check" },
  { key: "reflect", label: "Reflect" },
];

const WARM = /warm|loosen|stretch first|разминк|разогре/i;
const REFLECT = /reflect|note what|felt hard|journal|write down|one sentence|заметк|рефлекс|запиш|что далось/i;
const CHECK = /check|test yourself|self-test|play it through|record yourself|run[- ]through|without stopping|провер|прогон|запиши себя/i;

/** The phase of a lesson step: from its words, else from where it sits in the lesson (four steps are the whole arc). */
export function phaseOf(title: string, index: number, count: number): Phase {
  if (count === 4 && index === 1) return "practice";
  if (WARM.test(title)) return "warmup";
  if (REFLECT.test(title)) return "reflect";
  if (CHECK.test(title)) return "check";
  if (count > 2 && index === 0) return "warmup";
  if (count > 2 && index === count - 1) return "reflect";
  if (count === 4 && index === 2) return "check";
  return "practice";
}

/** The same steps squeezed into `total` minutes (at least one minute each, adding up exactly). */
export function quickSteps<T extends { minutes: number }>(steps: T[], total: number): T[] {
  if (!steps.length) return steps;
  const sum = steps.reduce((a, s) => a + s.minutes, 0) || steps.length;
  const target = Math.max(total, steps.length);
  const raw = steps.map((s) => (s.minutes / sum) * target);
  const out = raw.map((r) => Math.max(1, Math.floor(r)));
  let diff = target - out.reduce((a, b) => a + b, 0);
  // Hand the leftover minutes to the steps that lost the most in rounding (the main practice first).
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r), size: r })).sort((a, b) => b.frac - a.frac || b.size - a.size);
  for (let k = 0; diff > 0; k = (k + 1) % order.length, diff--) out[order[k]!.i]!++;
  for (let k = 0; diff < 0; k = (k + 1) % order.length) {
    const i = order[order.length - 1 - k]!.i;
    if (out[i]! > 1) {
      out[i]!--;
      diff++;
    }
  }
  return steps.map((s, i) => ({ ...s, minutes: out[i]! }));
}

/** A level for a library item, from the week of the plan it fits best (0 = useful the whole way). */
export function levelOfWeek(week: number, weeks: number): "Any level" | "Beginner" | "Intermediate" | "Advanced" {
  if (!week) return "Any level";
  const f = week / Math.max(1, weeks);
  return f <= 1 / 3 ? "Beginner" : f <= 2 / 3 ? "Intermediate" : "Advanced";
}

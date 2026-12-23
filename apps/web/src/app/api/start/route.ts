import { z } from "zod";
import { builtinDraft, schedule, weeksBetween } from "@/server/planner";
import { answersSchema, pastToday } from "@/server/planner/answers";
import { allow, clientIp } from "@/server/rate-limit";
import { quickGoalCheck, reasonText } from "@/lib/goal-check";
import { track } from "@/server/analytics";
import { addDays, isoDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const body = answersSchema.extend({
  /** The visitor's own date and minutes past midnight: the server runs in UTC. */
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  now: z.number().int().min(0).max(1439),
  lang: z.enum(["en", "ru"]).default("en"),
});

/**
 * The first week of a plan, for somebody without an account: from the built-in lessons, so it is instant, free
 * and saves nothing. After they sign up, the coach writes the full plan from the same answers.
 */
export async function POST(req: Request) {
  if (!allow(`start:${clientIp(req.headers)}`, 60, 60 * 60_000)) return Response.json({ error: "Too many tries for now. Create an account and your plan is built there." }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Some answers are missing." }, { status: 400 });
  const { lang, now, ...input } = parsed.data;
  // A clock that is days off would give a week nobody can use.
  const server = isoDate();
  const today = input.today < addDays(server, -1) || input.today > addDays(server, 1) ? server : input.today;
  if (input.deadline <= today || input.deadline > addDays(today, 730)) return Response.json({ error: "Pick a deadline after today." }, { status: 400 });
  const check = quickGoalCheck(input.hobby, input.target);
  if (check.verdict === "invalid") return Response.json({ error: reasonText(check.reason), check }, { status: 422 });

  const weeks = weeksBetween(today, input.deadline);
  const goal = { ...input, startDate: today };
  const draft = builtinDraft(goal, weeks, lang);
  const all = schedule(draft, goal, today, [pastToday(today, now)], today);
  const first = all.filter((s) => s.date < addDays(today, 7));
  track("start_preview", { minutes: input.minutes, per_week: input.perWeek, weeks });
  return Response.json({
    weeks,
    total: all.length,
    sessions: (first.length ? first : all.slice(0, 1)).map((s) => ({ date: s.date, start: s.start, minutes: s.minutes, title: s.title, detail: s.detail, steps: s.steps.map((x) => ({ title: x.title, minutes: x.minutes })) })),
    path: draft.weeks.reduce<{ from: number; to: number; title: string }[]>((out, w) => {
      const last = out.at(-1);
      if (last?.title === w.milestone.title) last.to = w.week;
      else out.push({ from: w.week, to: w.week, title: w.milestone.title });
      return out;
    }, []),
  });
}

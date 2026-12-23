import { z } from "zod";
import { logAction } from "@/server/activity";
import { currentProfile, currentUser } from "@/lib/session";
import { aiDraft, builtinDraft, weeksBetween, type GoalInput } from "@/server/planner";
import { answersSchema } from "@/server/planner/answers";
import { checkGoal } from "@/server/planner/check";
import { reasonText } from "@/lib/goal-check";
import { translate } from "@/lib/i18n";
import { saveDraftAsGoal } from "@/server/data";
import { userClock } from "@/server/clock";
import { track } from "@/server/analytics";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const body = answersSchema.extend({
  useAi: z.boolean().default(true),
  /** For anonymous analytics only: whether it is the first plan, and whether it was made on /start before the account. */
  first: z.boolean().default(false),
  kept: z.boolean().default(false),
});

/**
 * Builds a plan and streams it to the browser as JSON lines while it is being written:
 * {"type":"status"|"summary"|"week"|"fallback"|"saved"|"error", ...}
 */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Some answers are missing." }, { status: 400 });
  const { kept, first, useAi, ...answers } = parsed.data;
  const input: GoalInput = { ...answers, startDate: (await userClock(u.id)).date };
  if (input.deadline <= input.startDate!) return Response.json({ error: "Pick a deadline after today." }, { status: 400 });
  // Never build a plan for random letters or something that is not a hobby (the wizard asked first; cached).
  const lang = await currentProfile(u.id).then((p) => (p.lang === "ru" ? "ru" : "en")).catch(() => "en" as const);
  const check = await checkGoal(input.hobby, input.target, { lang });
  if (check.verdict === "invalid")
    return Response.json({ error: check.message || translate(reasonText(check.reason), lang), check }, { status: 422 });
  const weeks = weeksBetween(input.startDate!, input.deadline);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      const started = Date.now();
      try {
        let draft;
        let source: "ai" | "builtin" = "ai";
        if (useAi) {
          const gen = aiDraft(input, weeks, req.signal, lang);
          for (;;) {
            const next = await gen.next();
            if (next.done) {
              draft = next.value;
              break;
            }
            if (next.value.type === "fallback") source = "builtin";
            send(next.value);
          }
        } else {
          draft = builtinDraft(input, weeks, lang);
          source = "builtin";
          for (const w of draft.weeks) send({ type: "week", week: w });
        }
        // The person left before the plan was ready: keep nothing.
        if (req.signal.aborted) return;
        const saved = await saveDraftAsGoal(u.id, input, draft, source);
        track("onboarding_completed", { first, kept, source, minutes: input.minutes, per_week: input.perWeek, free_blocks: input.freeSlots.length, ms: Date.now() - started });
        track("session_planned", { count: saved.sessions, via: "plan" });
        void logAction(u.id, "create_goal", { sessions: saved.sessions, first });
        send({ type: "saved", ...saved, source, ms: Date.now() - started });
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Could not build the plan." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}

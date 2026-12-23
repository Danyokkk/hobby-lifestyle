import "server-only";
import { translate } from "@/lib/i18n";
import type { CoachEffect } from "@/lib/coach";
import { phaseOf } from "@/lib/lesson";
import { lessonAnswer, lessonFallback } from "@/lib/technique";
import * as data from "../data";
import { runCoachTool } from "./coach-tools";
import type { ScreenItem } from "./guard";
import { isGoodbye } from "@/lib/talk";

/**
 * The coach without a model: when the free AI is busy, over its limit, or not set up, common requests
 * still work (10 minutes now, start the lesson, plan my week, move or skip the next session, a timer,
 * connect Google, open a page). Everything goes through the same checked tools and Confirm bar.
 */

type Step = { name: string; args: Record<string, unknown> };
export type RulesReply = { text: string; steps: { name: string; result: string; effect?: CoachEffect }[] };

const PAGES: [RegExp, string][] = [
  [/calendar|planner|\bplan\b|календар|планер|расписан|план\b/, "/calendar?view=week"],
  [/goals?\b|hobb(y|ies)|цел[иья]|хобби/, "/goals"],
  [/habits?|привычк/, "/habits"],
  [/stats|progress|статист|прогресс/, "/stats"],
  [/settings|настройк/, "/settings"],
  [/connections?|подключени/, "/connections"],
  [/today|home|сегодня|главн/, "/today"],
];

/** The step they are on in a live lesson, for lesson help without a model. */
async function lessonScene(userId: string, lessonId: string, stepIndex = 0) {
  const row = await data.getSession(userId, lessonId);
  if (!row) return null;
  const steps = row.s.steps.length ? row.s.steps : [{ title: row.s.title, minutes: row.s.minutes, tip: row.s.detail }];
  const i = Math.max(0, Math.min(stepIndex, steps.length - 1));
  return { hobby: row.g.hobby, step: steps[i]!, next: steps[i + 1], phase: phaseOf(steps[i]!.title, i, steps.length) };
}

export async function rulesReply(userId: string, message: string, ctx: { lang: string; screen: ScreenItem[]; lessonId?: string; lessonStep?: number }): Promise<RulesReply> {
  const m = message.toLowerCase();
  const tr = (text: string, vars?: Record<string, string | number>) => translate(text, ctx.lang, vars);
  // A goodbye ends a voice conversation: a short goodbye back, in their language.
  if (isGoodbye(message)) {
    const bye = { ru: "До встречи! Я запомню, на чём мы остановились.", el: "Τα λέμε! Θα θυμάμαι πού σταματήσαμε." } as Record<string, string>;
    return { text: bye[ctx.lang] ?? "Bye for now! I'll remember where we left off.", steps: [] };
  }
  const d = await data.dashboard(userId);
  const today = d.today.find((r) => r.s.status === "planned");
  const next = today ?? d.next ?? null;
  const firstGoal = d.goals[0]?.goal;

  let steps: Step[] = [];
  let text = "";

  const minutes = /(\d{1,3})\s*(m\b|min|мин)/.exec(m)?.[1];
  // In a lesson: help with the step itself (technique, chords, breathing, what's next), with a visual.
  const scene = ctx.lessonId ? await lessonScene(userId, ctx.lessonId, ctx.lessonStep) : null;
  const help = scene && !/timer|таймер|\b(10|ten)\b.*min|десять минут|10 мин/.test(m) ? lessonAnswer({ message, lang: ctx.lang, ...scene }) : null;
  if (help) {
    text = help.text;
    if (help.visual) steps = [{ name: "show_visual", args: help.visual }];
  } else if (/\b(10|ten)\b.*(min|minute)|десять минут|10 мин/.test(m) || /only have \d+/.test(m)) {
    if (next) {
      steps = [{ name: "show_lesson", args: { session_id: next.s.id, quick: true } }];
      text = tr("Here is the 10-minute version of {title}.", { title: next.s.title });
    } else text = tr("Set a goal first, then ten minutes is one tap away.");
  } else if (/timer|таймер/.test(m)) {
    steps = [{ name: "start_timer", args: { minutes: Number(minutes) || 10, label: tr("Practice") } }];
    text = tr("Timer started: {n} minutes.", { n: Number(minutes) || 10 });
  } else if (/(plan|fill|schedule|organi[sz]e).*(week|planner|days)|распланир|заполн|спланир/.test(m)) {
    if (firstGoal) {
      steps = [{ name: "fill_planner", args: { goal_id: firstGoal.id, sessions: 3 } }];
      text = tr("Here are times that fit this week. Check them and press Confirm.");
    } else text = tr("Set a goal first, then I can fill your week.");
  } else if (/skip|пропуст/.test(m)) {
    if (next) {
      steps = [{ name: "skip_session", args: { session_id: next.s.id } }];
      text = tr("Skip {title}? Press Confirm.", { title: next.s.title });
    } else text = tr("Nothing planned to skip.");
  } else if (/move|reschedul|postpone|later|another time|перенес|перенос|позже|другое время/.test(m)) {
    if (next) {
      steps = [{ name: "reschedule_session", args: { session_id: next.s.id } }];
      text = tr("Here is the next free slot for {title}. Press Confirm to move it.", { title: next.s.title });
    } else text = tr("Nothing planned to move.");
  } else if (/google|connect.*calendar|подключ.*календар|синхрон/.test(m)) {
    steps = [{ name: "guide", args: { steps: [{ path: "/today", target: "nav-connections", text: tr("Open Connected apps") }, { path: "/connections", target: "connect-google", text: tr("Connect Google Calendar here") }] } }];
    text = tr("I'll show you where to click.");
  } else if (/learn|new (goal|hobby)|хочу (научиться|начать)|научиться|нов(ая|ое) (цель|хобби)/.test(m)) {
    steps = [{ name: "navigate", args: { path: "/new" } }];
    text = tr("Pick a hobby and get your first session tonight");
  } else if (/start|begin|practi[cs]e now|let'?s go|начать|начн[её]м|поехали|заниматься/.test(m) && !/how|как/.test(m)) {
    if (next) {
      steps = [{ name: "show_lesson", args: { session_id: next.s.id } }];
      text = tr("Opening {title}.", { title: next.s.title });
    } else text = tr("Set a goal first, then ten minutes is one tap away.");
  } else {
    const page = /open|go to|show|take me|открой|перейди|покажи/.test(m) ? PAGES.find(([r]) => r.test(m)) : undefined;
    if (page) {
      steps = [{ name: "navigate", args: { path: page[1] } }];
      text = tr("Opening it now.");
    }
  }

  if (!text && scene) text = lessonFallback({ ...scene, lang: ctx.lang });
  if (!text) {
    text = tr("I can still help with quick actions: \"10 minutes now\", \"start my session\", \"plan my week\", \"move my next session\", \"set a 15-minute timer\" or \"open my plan\".");
  }

  const out: RulesReply["steps"] = [];
  for (const s of steps) {
    const r = await runCoachTool(userId, s.name, s.args, ctx);
    if (r.result.startsWith("Error:") || (!r.effect && !["get_overview", "list_sessions"].includes(s.name))) return { text: r.result.startsWith("Error:") ? tr("That did not work. Try again.") : r.result, steps: out };
    out.push({ name: s.name, result: r.result, effect: r.effect });
  }
  return { text, steps: out };
}

import "server-only";
import { and, eq } from "drizzle-orm";
import { db, goal } from "@hobby/db";
import { translate } from "@/lib/i18n";
import { addDays, minutesToTime, timeToMinutes } from "@/lib/utils";
import { insideFreeTime, nextFreeSlot, overlapsAny, slotNear, type Taken } from "@/lib/slots";
import { HABIT_ICONS, habitIcon } from "@/lib/icons";
import { isShownLink, nearestMinutes, type CoachEffect, type CoachOp, type Proposal } from "@/lib/coach";
import type { ToolDef } from "../ai/openai";
import * as data from "../data";
import { slotContext } from "../reschedule";
import { userClock } from "../clock";
import { runTool, TOOLS, LESSON_TOOLS } from "./tools";
import { cleanText, pageKind, calendarPath, type ScreenItem } from "./guard";

/**
 * The in-app coach's tools. Unlike the MCP/REST tools (which act at once for an agent the person set up),
 * anything that changes data here comes back as a proposal: the person sees it on screen and presses
 * Confirm (and can Undo). Descriptions are short on purpose: free models have small per-minute budgets.
 */

const fn = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): ToolDef => ({
  type: "function",
  name,
  description,
  parameters: { type: "object", properties, required, additionalProperties: false },
});
const str = (description?: string) => ({ type: "string", ...(description ? { description } : {}) });
const int = (minimum: number, maximum: number, description?: string) => ({ type: "integer", minimum, maximum, ...(description ? { description } : {}) });
const pick = (name: string) => TOOLS.find((t) => t.type === "function" && t.name === name)!;

/** Ids the shell always shows, whatever the page. */
export const NAV_IDS = ["nav-today", "nav-calendar", "nav-goals", "nav-stats", "nav-connections", "nav-settings", "notifications", "search", "user-menu"];

export const COACH_TOOLS: ToolDef[] = [
  pick("get_overview"),
  pick("list_sessions"),
  fn("highlight", "Spotlight one element on the person's screen with a short hint (max 12 words). target: an id from SCREEN or a nav id.", { target: str(), text: str() }, ["target"]),
  fn("move_cursor", "Glide the coach's pointer to an element on screen to show where it is (it never clicks).", { target: str(), text: str() }, ["target"]),
  fn("navigate", "Open a page: /today, /calendar = Plan (add ?view=agenda|week|month|day; agenda is the list), /goals = Hobbies, /goals/<goal_id>, /stats = Progress, /habits = Small habits, /community = Leaderboard, /connections = Connected apps, /settings, /new = a new hobby.", { path: str() }, ["path"]),
  fn("show_lesson", "Open a session to practise it now (steps, timer, tutorials). quick=true: the 10-minute version.", { session_id: str(), quick: { type: "boolean" } }, ["session_id"]),
  fn("start_timer", "Start a floating practice timer on screen.", { minutes: int(1, 120), label: str("Max 4 words") }, ["minutes", "label"]),
  fn(
    "ask_choice",
    "Show 2-4 tappable answers under your question when you need their choice before acting (which session, which time, how long). Ask the question in your reply too, then wait.",
    { options: { type: "array", minItems: 2, maxItems: 4, items: str("Max 40 characters, in their language") } },
    ["options"],
  ),
  fn(
    "schedule_session",
    "Propose an extra session for a goal. Leave date and start out to use the next free slot. The person confirms on screen.",
    { goal_id: str(), minutes: int(5, 180), title: str(), date: str("YYYY-MM-DD"), start: str("HH:MM") },
    ["goal_id", "minutes"],
  ),
  fn("reschedule_session", "Propose moving a session. Leave date and start out for the next free slot. The person confirms.", { session_id: str(), date: str("YYYY-MM-DD"), start: str("HH:MM") }, ["session_id"]),
  fn("fill_planner", "Propose sessions for a goal in the person's free time over the next days; they appear in the plan to confirm.", { goal_id: str(), sessions: int(1, 7), minutes: int(5, 180), days: int(1, 14) }, ["goal_id", "sessions"]),
  fn("skip_session", "Propose skipping a planned session (confirmed on screen).", { session_id: str() }, ["session_id"]),
  fn("complete_session", "Propose marking a session done (confirmed on screen).", { session_id: str() }, ["session_id"]),
  fn(
    "create_hobby_plan",
    "Fill in the new hobby form on screen while they watch; they check it and press Build. Ask first for what is missing; offer defaults (Beginner, 8 weeks, 25 min, 3 a week).",
    {
      hobby: str("Max 32 characters"),
      target: str("The goal in their words"),
      level: { type: "string", enum: ["Beginner", "Some experience", "Intermediate", "Advanced"] },
      weeks: int(1, 26),
      minutes: int(10, 90),
      per_week: int(1, 7),
    },
    ["hobby", "target"],
  ),
  fn("create_habit", "Propose a small daily or weekly habit (confirmed on screen).", { title: str(), icon: { type: "string", enum: [...HABIT_ICONS] }, per_week: int(1, 7) }, ["title"]),
  fn(
    "guide",
    "Walk them through clicks across pages: each step spotlights one element and waits for their click. Use for 'how do I…' (connect Google: nav-connections, connect-google). For deleting, guide to the button; they click it.",
    {
      steps: {
        type: "array",
        minItems: 1,
        maxItems: 6,
        items: { type: "object", properties: { path: str(), target: str(), text: str() }, required: ["path", "target", "text"], additionalProperties: false },
      },
    },
    ["steps"],
  ),
];

/** In a live lesson: no page changes; visuals and the timer instead. */
export const COACH_LESSON_TOOLS: ToolDef[] = [
  ...COACH_TOOLS.filter((t) => t.type === "function" && ["get_overview", "list_sessions", "highlight", "move_cursor", "start_timer"].includes(t.name)),
  ...LESSON_TOOLS,
];

/** Changes that need the person's Confirm. */
export const PROPOSING = new Set(["schedule_session", "reschedule_session", "fill_planner", "skip_session", "complete_session", "create_habit"]);

const realDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const realTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

function dayLabel(date: string, today: string, lang: string) {
  if (date === today) return translate("Today", lang);
  if (date === addDays(today, 1)) return translate("Tomorrow", lang);
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
const range = (start: string, minutes: number) => `${start}–${minutesToTime(timeToMinutes(start) + minutes)}`;

type Ctx = { lang: string; screen: ScreenItem[]; lessonId?: string };
type Out = { result: string; effect?: CoachEffect };

let seq = 0;
function propose(title: string, lines: string[], ops: CoachOp[]): Out {
  const proposal: Proposal = { id: `pr_${Date.now().toString(36)}${(seq++).toString(36)}`, title, lines, ops };
  return {
    result: `Proposed on screen, waiting for their Confirm: ${title}. ${lines.join("; ")}. Tell them in one short line what you proposed; it is not done until they confirm.`,
    effect: { kind: "propose", proposal },
  };
}

async function ownGoal(userId: string, id: string) {
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(id)) return null;
  const [g] = await db().select({ id: goal.id, hobby: goal.hobby, emoji: goal.emoji, status: goal.status }).from(goal).where(and(eq(goal.id, id), eq(goal.userId, userId)));
  return g && g.status === "active" ? g : null;
}

export async function runCoachTool(userId: string, name: string, args: Record<string, unknown>, ctx: Ctx): Promise<Out> {
  try {
    return await run(userId, name, args ?? {}, ctx);
  } catch (err) {
    console.warn(`[coach] ${name} failed:`, err instanceof Error ? err.message : err);
    return { result: "Error: that did not work. Check the values and try again." };
  }
}

async function run(userId: string, name: string, args: Record<string, unknown>, ctx: Ctx): Promise<Out> {
  const s = (k: string) => String(args[k] ?? "").trim();
  const tr = (text: string, vars?: Record<string, string | number>) => translate(text, ctx.lang, vars);

  switch (name) {
    case "get_overview":
    case "list_sessions":
    case "guide":
      return runTool(userId, name, args);

    case "highlight":
    case "move_cursor": {
      const target = s("target");
      if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(target)) return { result: "Error: target must be an element id from SCREEN." };
      const onScreen = NAV_IDS.includes(target) || ctx.screen.some((x) => x.id === target) || !ctx.screen.length;
      if (!onScreen) return { result: `Error: "${target}" is not on this screen. navigate first, or use guide for another page.` };
      const text = cleanText(s("text"), 90) || undefined;
      return { result: `Showing ${target} on screen.`, effect: name === "highlight" ? { kind: "highlight", target, text } : { kind: "cursor", target, text } };
    }

    case "navigate": {
      const path = s("path");
      const kind = pageKind(path);
      if (!kind) return { result: "Error: not a page of the app." };
      if (kind.kind === "goal" && !(await ownGoal(userId, kind.id))) return { result: "Error: no such goal. Call get_overview for ids." };
      if (kind.kind === "lesson") return run(userId, "show_lesson", { session_id: kind.id }, ctx);
      const href = calendarPath(path) ?? path.split("?")[0]!;
      return { result: `Opened ${href}.`, effect: { kind: "navigate", href } };
    }

    case "show_lesson": {
      const row = await data.getSession(userId, s("session_id"));
      if (!row) return { result: "Error: no such session. Call get_overview or list_sessions for real ids." };
      const quick = args.quick === true && row.s.minutes > 10;
      return { result: `Opened the session "${row.s.title}"${quick ? " (10-minute version)" : ""}.`, effect: { kind: "navigate", href: `/lesson/${row.s.id}${quick ? "?quick=10" : ""}` } };
    }

    case "ask_choice": {
      const options = [...new Set((Array.isArray(args.options) ? args.options : []).map((o) => cleanText(String(o ?? ""), 40)).filter(Boolean))].slice(0, 4);
      if (options.length < 2) return { result: "Error: give 2-4 short options." };
      return { result: "Shown as buttons under your reply. Wait for their answer before acting.", effect: { kind: "choices", options } };
    }
    case "start_timer": {
      const minutes = Math.max(1, Math.min(120, Math.round(Number(args.minutes) || 10)));
      const label = cleanText(s("label"), 40) || tr("Practice");
      return { result: `A ${minutes}-minute timer is running on screen.`, effect: { kind: "timer", minutes, label } };
    }

    case "schedule_session": {
      const g = await ownGoal(userId, s("goal_id"));
      if (!g) return { result: "Error: no such active goal. Call get_overview for ids." };
      const minutes = Math.max(5, Math.min(180, Math.round(Number(args.minutes) || 25)));
      const ctxs = await slotContext(userId);
      let date = s("date");
      let start = s("start");
      let note = "";
      if (date || start) {
        if (!realDay(date) || !realTime(start)) return { result: "Error: date must be YYYY-MM-DD and start HH:MM (or leave both out for the next free slot)." };
        if (date < ctxs.clock.date || (date === ctxs.clock.date && timeToMinutes(start) < ctxs.clock.minutes)) return { result: "Error: that time has passed. Pick a later one or leave it out." };
        const clash = overlapsAny(date, start, minutes, ctxs.taken);
        if (clash) {
          // The nearest free time after the one they asked for (that day first), not the next free slot from now.
          const near = slotNear({ date, start, today: ctxs.clock.date, nowMinutes: ctxs.clock.minutes, minutes, free: ctxs.free, taken: ctxs.taken });
          if (!near) return { result: "Error: no free time after that in the next two weeks. Ask them for another time." };
          note = ` ${start} overlaps something at ${clash.start}; the nearest free time after it was used instead.`;
          ({ date, start } = near);
        }
      }
      if (!date) {
        const slot = nextFreeSlot({ from: ctxs.clock.date, nowMinutes: ctxs.clock.minutes, minutes, free: ctxs.free, taken: ctxs.taken, preferStart: "19:00" });
        if (!slot) return { result: "Error: no free slot in the next two weeks. Ask them for a time." };
        date = slot.date;
        start = slot.start;
      }
      const title = cleanText(s("title"), 80) || tr("Extra session: {hobby}", { hobby: tr(g.hobby) });
      const out = propose(tr("Add a session"), [`${tr(g.hobby)} · ${dayLabel(date, ctxs.clock.date, ctx.lang)} · ${range(start, minutes)} · ${title}`], [
        { op: "add", goalId: g.id, date, start, minutes, title, hobby: g.hobby, icon: g.emoji },
      ]);
      return { ...out, result: out.result + note };
    }

    case "reschedule_session": {
      const row = await data.getSession(userId, s("session_id"));
      if (!row || row.s.status !== "planned") return { result: "Error: no such planned session. Call list_sessions for ids." };
      const ctxs = await slotContext(userId);
      const others: Taken[] = ctxs.taken.filter((x) => (x as { id?: string }).id !== row.s.id);
      let date = s("date");
      let start = s("start");
      let note = "";
      if (date || start) {
        if (!realDay(date)) date = row.s.date;
        if (!realTime(start)) start = row.s.start;
        if (date < ctxs.clock.date || (date === ctxs.clock.date && timeToMinutes(start) < ctxs.clock.minutes)) return { result: "Error: that time has passed. Pick a later one or leave it out." };
        const clash = overlapsAny(date, start, row.s.minutes, others);
        if (clash) {
          // The nearest free time after the one they asked for (that day first). Its current slot counts as taken.
          const near = slotNear({ date, start, today: ctxs.clock.date, nowMinutes: ctxs.clock.minutes, minutes: row.s.minutes, free: ctxs.free, taken: [...others, { date: row.s.date, start: row.s.start, minutes: row.s.minutes }] });
          if (!near) return { result: "Error: no free time after that in the next two weeks. Ask them for another time." };
          note = ` ${start} overlaps something at ${clash.start}; the nearest free time after it was used instead.`;
          ({ date, start } = near);
        }
      }
      if (!date) {
        // "Move it" means somewhere else: its own slot counts as taken, and so do days with the same hobby.
        const avoid = new Set(ctxs.upcoming.filter((u) => u.goalId === row.s.goalId && u.id !== row.s.id).map((u) => u.date));
        avoid.add(row.s.date);
        const slot = nextFreeSlot({ from: ctxs.clock.date, nowMinutes: ctxs.clock.minutes, minutes: row.s.minutes, free: ctxs.free, taken: [...others, { date: row.s.date, start: row.s.start, minutes: row.s.minutes }], preferStart: row.s.start, avoid });
        if (!slot) return { result: "Error: no free slot in the next two weeks. Ask them for a time." };
        date = slot.date;
        start = slot.start;
      }
      if (date === row.s.date && start === row.s.start) return { result: "It is already at that time." };
      const out = propose(tr("Move a session"), [`${row.s.title}: ${dayLabel(row.s.date, ctxs.clock.date, ctx.lang)} ${row.s.start} → ${dayLabel(date, ctxs.clock.date, ctx.lang)} ${start}`], [
        { op: "move", id: row.s.id, date, start, title: row.s.title, fromDate: row.s.date, fromStart: row.s.start },
      ]);
      return { ...out, result: out.result + note };
    }

    case "fill_planner": {
      const g = await ownGoal(userId, s("goal_id"));
      if (!g) return { result: "Error: no such active goal. Call get_overview for ids." };
      const ctxs = await slotContext(userId);
      const count = Math.max(1, Math.min(7, Math.round(Number(args.sessions) || 3)));
      const minutes = Math.max(5, Math.min(180, Math.round(Number(args.minutes) || ctxs.sessionMinutes || 25)));
      const days = Math.max(1, Math.min(14, Math.round(Number(args.days) || 7)));
      const until = addDays(ctxs.clock.date, days - 1);
      const taken: Taken[] = [...ctxs.taken];
      const avoid = new Set(ctxs.upcoming.filter((u) => u.goalId === g.id).map((u) => u.date));
      const ops: CoachOp[] = [];
      const title = tr("Extra session: {hobby}", { hobby: tr(g.hobby) });
      for (let i = 0; i < count; i++) {
        const slot = nextFreeSlot({ from: ctxs.clock.date, nowMinutes: ctxs.clock.minutes, minutes, free: ctxs.free, taken, preferStart: "19:00", avoid, days });
        if (!slot || slot.date > until) break;
        ops.push({ op: "add", goalId: g.id, date: slot.date, start: slot.start, minutes, title, hobby: g.hobby, icon: g.emoji });
        taken.push({ date: slot.date, start: slot.start, minutes });
        avoid.add(slot.date);
      }
      if (!ops.length) return { result: "Error: no free slots left in that range (one session a day per hobby). Suggest a longer range or new free time in Settings." };
      // Honest about it when the free time is already full and a session lands outside it.
      const lines = ops.map((o) => (o.op === "add" ? `${dayLabel(o.date, ctxs.clock.date, ctx.lang)} · ${range(o.start, o.minutes)}${insideFreeTime(o.date, o.start, o.minutes, ctxs.free) || !ctxs.free.length ? "" : ` · ${tr("outside your free time")}`}` : ""));
      const out = propose(tr("Add {n} sessions to {hobby}", { n: ops.length, hobby: tr(g.hobby) }), lines, ops);
      return { ...out, result: out.result + (ops.length < count ? ` Only ${ops.length} free slots fit.` : ""), effect: out.effect };
    }

    case "skip_session":
    case "complete_session": {
      const row = await data.getSession(userId, s("session_id"));
      if (!row) return { result: "Error: no such session. Call list_sessions for ids." };
      if (name === "skip_session" && row.s.status !== "planned") return { result: "Error: only a planned session can be skipped." };
      if (name === "complete_session" && row.s.status === "done") return { result: "It is already done." };
      const today = (await userClock(userId)).date;
      const line = `${row.s.title} · ${dayLabel(row.s.date, today, ctx.lang)} ${row.s.start}`;
      return name === "skip_session"
        ? propose(tr("Skip a session"), [line], [{ op: "skip", id: row.s.id, title: row.s.title }])
        : propose(tr("Mark a session done"), [line], [{ op: "done", id: row.s.id, title: row.s.title }]);
    }

    case "create_habit": {
      const title = cleanText(s("title"), 80);
      if (!title) return { result: "Error: give the habit a title." };
      const perWeek = Math.max(1, Math.min(7, Math.round(Number(args.per_week) || 7)));
      return propose(tr("New habit"), [perWeek === 7 ? `${title} · ${tr("every day")}` : `${title} · ${tr("{n} times a week", { n: perWeek })}`], [
        { op: "habit", title, icon: habitIcon(s("icon"), title), perWeek },
      ]);
    }

    case "create_hobby_plan": {
      const hobby = cleanText(s("hobby"), 32);
      const target = cleanText(s("target"), 200);
      if (!hobby || target.length < 3) return { result: "Error: the hobby and a goal of at least 3 characters are needed." };
      const LEVELS = ["Beginner", "Some experience", "Intermediate", "Advanced"];
      const fill = {
        hobby,
        target,
        level: LEVELS.includes(s("level")) ? s("level") : "Beginner",
        weeks: Math.max(1, Math.min(26, Math.round(Number(args.weeks) || 8))),
        minutes: nearestMinutes(Number(args.minutes) || 25),
        perWeek: Math.max(1, Math.min(7, Math.round(Number(args.per_week) || 3))),
        build: false,
      };
      return { result: "The New goal form is filling itself in on screen. They check it and press Build my plan. Tell them that in one line.", effect: { kind: "wizard", fill } };
    }

    case "show_visual": {
      // Videos only from this lesson's own tutorials or its goal's checked library: never a made-up link.
      if (s("kind") === "video") {
        const url = s("url");
        const row = ctx.lessonId ? await data.getSession(userId, ctx.lessonId) : null;
        const lib = row ? await data.goalLibrary(userId, row.s.goalId) : { library: [] };
        const known = [...(row?.s.resources ?? []).map((r) => r.url), ...lib.library.map((r) => r.url)];
        if (!known.includes(url) || !isShownLink(url)) return { result: "Error: only this lesson's own tutorials can be shown as video. Describe the technique instead." };
      }
      return runTool(userId, name, args);
    }

    default:
      return { result: `Error: unknown tool ${name}.` };
  }
}

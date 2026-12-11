import "server-only";
import { translate } from "@/lib/i18n";
import { addDays, isoDate } from "@/lib/utils";
import type { ToolDef } from "../ai/openai";
import * as data from "../data";

/**
 * What the assistant can do in the app. Every tool acts as the signed-in user only.
 * `client` effects (open a page, start a tour) are sent to the browser to perform.
 */
export const TOOLS: ToolDef[] = [
  {
    type: "function",
    name: "get_overview",
    description: "The user's goals (with ids), progress, streak, level, today's and the next sessions. Call before answering questions about their plan.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    type: "function",
    name: "list_sessions",
    description: "Sessions between two dates (inclusive), with ids, times and status.",
    parameters: {
      type: "object",
      properties: { from: { type: "string", description: "YYYY-MM-DD" }, to: { type: "string", description: "YYYY-MM-DD" } },
      required: ["from", "to"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "move_session",
    description: "Move a session to another day and/or time. Google Calendar follows automatically.",
    parameters: {
      type: "object",
      properties: {
        session_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        start: { type: "string", description: "HH:MM, 24-hour" },
      },
      required: ["session_id", "date", "start"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "complete_session",
    description: "Mark a session as done (awards XP).",
    parameters: { type: "object", properties: { session_id: { type: "string" } }, required: ["session_id"], additionalProperties: false },
  },
  {
    type: "function",
    name: "skip_session",
    description: "Mark a session as skipped.",
    parameters: { type: "object", properties: { session_id: { type: "string" } }, required: ["session_id"], additionalProperties: false },
  },
  {
    type: "function",
    name: "add_session",
    description: "Add an extra practice session to one of the user's goals.",
    parameters: {
      type: "object",
      properties: {
        goal_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        start: { type: "string", description: "HH:MM" },
        minutes: { type: "integer" },
        title: { type: "string" },
      },
      required: ["goal_id", "date", "start", "minutes", "title"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "create_habit",
    description: "Create a small recurring habit.",
    parameters: {
      type: "object",
      properties: { title: { type: "string" }, emoji: { type: "string" }, per_week: { type: "integer", minimum: 1, maximum: 7 } },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "open_page",
    description: "Open a page of the app for the user: /today, /calendar, /goals, /habits, /stats, /community, /connections, /settings, /new (new goal), or /lesson/<session_id> (start a live lesson).",
    parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false },
  },
  {
    type: "function",
    name: "start_tutorial",
    description: "Start an interactive guided tour that highlights the real screen. Use when the user asks how something works or 'show me'. Names: app (overview), calendar, lesson, habits, connections.",
    parameters: {
      type: "object",
      properties: { name: { type: "string", enum: ["app", "calendar", "lesson", "habits", "connections"] } },
      required: ["name"],
      additionalProperties: false,
    },
  },
];

export type ClientEffect = { kind: "navigate"; href: string } | { kind: "tour"; name: string } | { kind: "refresh" };

/** Short, human labels for the tool chips in the chat, in the app's language. */
export function toolLabel(name: string, args: Record<string, unknown>, lang = "en"): string {
  const tr = (text: string, vars?: Record<string, string | number>) => translate(text, lang, vars);
  const v = (k: string) => String(args[k] ?? "");
  switch (name) {
    case "get_overview":
      return tr("Looked at your plan");
    case "list_sessions":
      return tr("Checked your sessions");
    case "move_session":
      return tr("Moved a session to {date} {start}", { date: v("date"), start: v("start") });
    case "complete_session":
      return tr("Marked a session done");
    case "skip_session":
      return tr("Skipped a session");
    case "add_session":
      return tr("Added “{title}”", { title: v("title") });
    case "create_habit":
      return tr("New habit: {title}", { title: v("title") });
    case "open_page":
      return tr("Opening {path}", { path: v("path") });
    case "start_tutorial":
      return tr("Starting a live tutorial");
    default:
      return name;
  }
}

export async function runTool(
  userId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<{ result: string; effect?: ClientEffect }> {
  const s = (k: string) => String(args[k] ?? "");
  switch (name) {
    case "get_overview": {
      const d = await data.dashboard(userId);
      const upcoming = await data.sessionsBetween(userId, isoDate(), addDays(isoDate(), 7));
      return {
        result: JSON.stringify({
          today: isoDate(),
          level: d.level.level,
          xp: d.profile.xp,
          streak: d.streak,
          goals: d.goals.map((g) => ({ id: g.goal.id, hobby: g.goal.hobby, target: g.goal.target, deadline: g.goal.deadline, done: g.done, total: g.total })),
          next7days: upcoming.map((r) => ({ id: r.s.id, hobby: r.g.hobby, date: r.s.date, start: r.s.start, minutes: r.s.minutes, title: r.s.title, status: r.s.status })),
          habits: d.habits.map((h) => ({ id: h.id, title: h.title, doneToday: h.days.includes(isoDate()) })),
        }),
      };
    }
    case "list_sessions": {
      const rows = await data.sessionsBetween(userId, s("from"), s("to"));
      return { result: JSON.stringify(rows.slice(0, 60).map((r) => ({ id: r.s.id, hobby: r.g.hobby, date: r.s.date, start: r.s.start, minutes: r.s.minutes, title: r.s.title, status: r.s.status, steps: r.s.steps.map((x) => x.title) }))) };
    }
    case "move_session": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s("date")) || !/^\d{2}:\d{2}$/.test(s("start"))) return { result: "Error: date must be YYYY-MM-DD and start HH:MM." };
      const r = await data.updateSession(userId, s("session_id"), { date: s("date"), start: s("start") });
      return r ? { result: `Moved "${r.title}" to ${r.date} ${r.start}.`, effect: { kind: "refresh" } } : { result: "Error: no such session." };
    }
    case "complete_session": {
      const r = await data.completeSession(userId, s("session_id"));
      return r ? { result: `Done. +${r.reward.points} XP${r.milestoneDone ? `, milestone reached: ${r.milestoneDone}` : ""}.`, effect: { kind: "refresh" } } : { result: "Error: no such session, or it is already done." };
    }
    case "skip_session": {
      const r = await data.updateSession(userId, s("session_id"), { status: "skipped" });
      return r ? { result: `Skipped "${r.title}".`, effect: { kind: "refresh" } } : { result: "Error: no such session." };
    }
    case "add_session": {
      const r = await data.addSession(userId, { goalId: s("goal_id"), date: s("date"), start: s("start"), minutes: Number(args.minutes) || 30, title: s("title") });
      return r ? { result: `Added "${r.title}" on ${r.date} at ${r.start} (id ${r.id}).`, effect: { kind: "refresh" } } : { result: "Error: no such goal." };
    }
    case "create_habit": {
      const h = await data.createHabit(userId, { title: s("title"), emoji: s("emoji") || undefined, perWeek: Number(args.per_week) || 7 });
      return { result: `Habit created: ${h.title}.`, effect: { kind: "refresh" } };
    }
    case "open_page": {
      const path = s("path");
      if (!/^\/[a-z0-9/_-]*$/i.test(path)) return { result: "Error: not a page of the app." };
      return { result: `Opened ${path}.`, effect: { kind: "navigate", href: path } };
    }
    case "start_tutorial":
      return { result: "The tutorial is running on the user's screen now.", effect: { kind: "tour", name: s("name") || "app" } };
    default:
      return { result: `Error: unknown tool ${name}.` };
  }
}

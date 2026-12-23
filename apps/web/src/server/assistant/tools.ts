import "server-only";
import { translate } from "@/lib/i18n";
import { addDays } from "@/lib/utils";
import type { ToolDef } from "../ai/openai";
import * as data from "../data";
import { HABIT_ICONS, habitIcon } from "@/lib/icons";
import type { CoachEffect, Visual } from "@/lib/coach";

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
      properties: { title: { type: "string" }, icon: { type: "string", enum: [...HABIT_ICONS] }, per_week: { type: "integer", minimum: 1, maximum: 7 } },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "open_page",
    description: "Open a page of the app for the user: /today, /calendar, /goals, /habits, /stats, /community, /connections, /settings, /new (a new hobby), or /lesson/<session_id> (practise a session now).",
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
  {
    type: "function",
    name: "guide",
    description: `Walk the user through doing something on the real screen: each step highlights one button in orange with your short hint, and moves on when they click it (your chat panel tucks away meanwhile). Use for any "how do I / help me / show me where" (connect Google Calendar, delete or archive a goal, add a habit, turn on reminders, install the app, add a passkey, change language, start a lesson, use the AI tools). For destructive actions, guide them to the button; they click it themselves.
Targets by page (use only these; give the page path for each step):
- any page: nav-today, nav-calendar (Plan), nav-goals (Hobbies), nav-stats (Progress), notifications (bell), user-menu (their picture), and inside that menu: nav-settings, nav-connections (Connected apps), search
- /today: next-up, start-lesson, ten-minutes, week, habits
- /new: own-hobby, goal-target, build-plan
- /goals: goal-card (their first hobby), new-goal
- /goals/<goal_id>: goal-next-lesson, goal-add-calendar, goal-more (its menu), and inside it goal-archive, goal-delete
- /calendar: add-session, cal-views, cal-grid, plan-more (its menu), and inside it export-ics
- /habits: habit-form, habit-list
- /connections: connect-google, mcp, tokens
- /settings: settings-free-time, settings-language, settings-privacy, settings-passkey (passkeys), settings-app, settings-reminders (lesson reminders switch), settings-install`,
    parameters: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          minItems: 1,
          maxItems: 6,
          items: {
            type: "object",
            properties: {
              path: { type: "string", description: "The page this step is on, e.g. /connections or /goals/goal_123" },
              target: { type: "string" },
              text: { type: "string", description: "What to do here, max 12 words, in the user's language" },
            },
            required: ["path", "target", "text"],
            additionalProperties: false,
          },
        },
      },
      required: ["steps"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "fill_new_goal",
    description:
      "Create a new goal for the user by filling in the New goal form on their screen while they watch (hobby, goal, level, deadline, time), then building the AI plan. Call it once you know the hobby and the goal in their words; ask in one short message for what is missing and offer defaults (Beginner, 8 weeks, 30 minutes, 3 times a week) so they can simply agree.",
    parameters: {
      type: "object",
      properties: {
        hobby: { type: "string", description: "Hobby name, e.g. Guitar, Running, Pottery (max 32 characters)" },
        target: { type: "string", description: "The goal in the user's words, e.g. Play 5 songs around a campfire" },
        level: { type: "string", enum: ["Beginner", "Some experience", "Intermediate", "Advanced"] },
        weeks: { type: "integer", minimum: 1, maximum: 26 },
        minutes: { type: "integer", enum: [15, 20, 30, 45, 60, 90] },
        per_week: { type: "integer", minimum: 1, maximum: 7 },
      },
      required: ["hobby", "target", "level", "weeks", "minutes", "per_week"],
      additionalProperties: false,
    },
  },
];

/** Tools that take the person to another page: not offered during a live lesson. */
export const NAV_TOOLS = new Set(["open_page", "start_tutorial", "guide", "fill_new_goal"]);

/** Only in lesson mode: put a visual next to the lesson. */
export const LESSON_TOOLS: ToolDef[] = [
  {
    type: "function",
    name: "show_visual",
    description:
      "Show a visual aid in the live lesson: metronome (bpm, beats_per_bar), breathing pacer (inhale, hold, exhale seconds, rounds), interval timer (work, rest seconds, rounds), checklist (items: short form cues), or video (url of a YouTube tutorial). Always give a short title.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["metronome", "breathing", "timer", "checklist", "video"] },
        title: { type: "string" },
        bpm: { type: "integer", minimum: 30, maximum: 240 },
        beats_per_bar: { type: "integer", minimum: 1, maximum: 12 },
        inhale: { type: "integer", minimum: 1, maximum: 15 },
        hold: { type: "integer", minimum: 0, maximum: 15 },
        exhale: { type: "integer", minimum: 1, maximum: 15 },
        work: { type: "integer", minimum: 5, maximum: 1800 },
        rest: { type: "integer", minimum: 0, maximum: 600 },
        rounds: { type: "integer", minimum: 1, maximum: 30 },
        items: { type: "array", items: { type: "string" }, maxItems: 8 },
        url: { type: "string" },
      },
      required: ["kind", "title"],
      additionalProperties: false,
    },
  },
];

export type { Visual } from "@/lib/coach";
/** What a tool asks the browser to do (shared with the coach's proposals, highlights and timer). */
export type ClientEffect = CoachEffect;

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
      return tr("Showing you around");
    case "guide":
      return tr("Showing you where to click");
    case "fill_new_goal":
      return tr("Filling in your new goal: {hobby}", { hobby: tr(v("hobby")) });
    case "show_visual":
      return tr("Showing: {title}", { title: v("title") });
    case "highlight":
      return tr("Pointing it out");
    case "move_cursor":
      return tr("Showing you where");
    case "navigate":
      return tr("Opening {path}", { path: v("path") });
    case "show_lesson":
      return tr("Opening the session");
    case "start_timer":
      return tr("Timer started");
    case "ask_choice":
      return tr("Asked you to choose");
    case "schedule_session":
      return tr("Proposed a session");
    case "reschedule_session":
      return tr("Proposed a new time");
    case "fill_planner":
      return tr("Drew sessions into your free time");
    case "create_hobby_plan":
      return tr("Filling in your new goal: {hobby}", { hobby: tr(v("hobby")) });
    default:
      return name;
  }
}

/** A real calendar day (2026-02-31 is not) and a real clock time. */
const realDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const realTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/**
 * Runs one tool for the assistant, the MCP server and the REST API. A tool never throws: any failure
 * comes back as "Error: …" so the AI can tell the person, instead of the whole answer breaking.
 */
export async function runTool(userId: string, name: string, args: Record<string, unknown>): Promise<{ result: string; effect?: ClientEffect }> {
  try {
    return await runToolUnchecked(userId, name, args ?? {});
  } catch (err) {
    console.warn(`[tools] ${name} failed:`, err instanceof Error ? err.message : err);
    return { result: "Error: that did not work. Check the values and try again." };
  }
}

async function runToolUnchecked(
  userId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<{ result: string; effect?: ClientEffect }> {
  const s = (k: string) => String(args[k] ?? "");
  switch (name) {
    case "get_overview": {
      const d = await data.dashboard(userId);
      const upcoming = await data.sessionsBetween(userId, d.date, addDays(d.date, 7));
      return {
        result: JSON.stringify({
          today: d.date,
          level: d.level.level,
          xp: d.profile.xp,
          streak: d.streak,
          goals: d.goals.map((g) => ({ id: g.goal.id, hobby: g.goal.hobby, target: g.goal.target, deadline: g.goal.deadline, done: g.done, total: g.total })),
          next7days: upcoming.map((r) => ({ id: r.s.id, hobby: r.g.hobby, date: r.s.date, start: r.s.start, minutes: r.s.minutes, title: r.s.title, status: r.s.status })),
          habits: d.habits.map((h) => ({ id: h.id, title: h.title, doneToday: h.days.includes(d.date) })),
        }),
      };
    }
    case "list_sessions": {
      if (!realDay(s("from")) || !realDay(s("to"))) return { result: "Error: from and to must be dates as YYYY-MM-DD." };
      const rows = await data.sessionsBetween(userId, s("from"), s("to"));
      return { result: JSON.stringify(rows.slice(0, 60).map((r) => ({ id: r.s.id, hobby: r.g.hobby, date: r.s.date, start: r.s.start, minutes: r.s.minutes, title: r.s.title, status: r.s.status, steps: r.s.steps.map((x) => x.title) }))) };
    }
    case "move_session": {
      if (!realDay(s("date")) || !realTime(s("start"))) return { result: "Error: date must be a real day as YYYY-MM-DD and start a time as HH:MM." };
      const r = await data.updateSession(userId, s("session_id"), { date: s("date"), start: s("start") });
      return r ? { result: `Moved "${r.title}" to ${r.date} ${r.start}.`, effect: { kind: "refresh" } } : { result: "Error: no such session." };
    }
    case "complete_session": {
      const r = await data.completeSession(userId, s("session_id"));
      return r ? { result: `Done. +${r.reward.points} XP${r.milestoneDone ? `, milestone reached: ${r.milestoneDone}` : ""}.`, effect: { kind: "refresh" } } : { result: "Error: no such session, or it is already done." };
    }
    case "skip_session": {
      const r = await data.skipSession(userId, s("session_id"));
      return r ? { result: `Skipped "${r.title}".`, effect: { kind: "refresh" } } : { result: "Error: no such planned session (finished sessions cannot be skipped)." };
    }
    case "add_session": {
      // A session (or a reminder) in the person's Hobby Lifestyle calendar. The hobby can be named instead of a
      // goal id: a hobby without a goal gets a simple one. No time given: their free time that day.
      const minutes = Math.round(Number(args.minutes) || 60);
      if (minutes < 5 || minutes > 240) return { result: "Error: minutes must be between 5 and 240." };
      if (s("date") && !realDay(s("date"))) return { result: "Error: date must be a real day as YYYY-MM-DD." };
      if (s("start") && !realTime(s("start"))) return { result: "Error: start must be a time as HH:MM (24-hour)." };
      let goalId = s("goal_id");
      let hobby = "";
      let note = "";
      if (!goalId) {
        if (s("hobby").trim()) {
          const g = await data.goalForHobby(userId, s("hobby"));
          goalId = g.id;
          hobby = g.hobby;
          if (g.created) note = ` A new goal "${g.hobby}" was created to keep it in (id ${g.id}).`;
        } else {
          const d = await data.dashboard(userId);
          if (d.goals.length !== 1) return { result: "Error: say which hobby it is (hobby), or give a goal_id from get_overview." };
          goalId = d.goals[0]!.goal.id;
          hobby = d.goals[0]!.goal.hobby;
        }
      }
      const [{ slotContext }, { nextFreeSlot, slotNear, slotOnDay }] = await Promise.all([import("../reschedule"), import("@/lib/slots")]);
      const ctx = await slotContext(userId);
      const date = s("date") && s("date") >= ctx.clock.date ? s("date") : ctx.clock.date;
      if (s("date") && s("date") < ctx.clock.date) return { result: "Error: that day has passed. Pick today or a later day." };
      const wanted = s("start");
      const slot = wanted
        ? slotNear({ date, start: wanted, today: ctx.clock.date, nowMinutes: ctx.clock.minutes, minutes, free: ctx.free, taken: ctx.taken })
        : s("date")
          ? slotOnDay({ date, today: ctx.clock.date, nowMinutes: ctx.clock.minutes, minutes, free: ctx.free, taken: ctx.taken, preferStart: "18:30" })
          : nextFreeSlot({ from: date, nowMinutes: ctx.clock.minutes, minutes, free: ctx.free, taken: ctx.taken, preferStart: "18:30" });
      if (!slot) return { result: "Error: no free time on or after that day. Ask them for a time." };
      if (wanted && (slot.date !== date || slot.start !== wanted)) note += ` ${wanted} was taken by another session, so it went to the nearest free time.`;
      if (!wanted && s("date") && slot.date !== date) note += ` Nothing fits on ${date} any more, so it went to the next free time.`;
      const title = (s("title").trim() || hobby || "Practice").slice(0, 120);
      const r = await data.addSession(userId, { goalId, date: slot.date, start: slot.start, minutes, title }, "coach");
      if (!r) return { result: "Error: no such goal. Call get_overview for ids, or give the hobby name instead." };
      return {
        result: `Added "${r.title}" to their Hobby Lifestyle calendar on ${r.date} at ${r.start} for ${minutes} min (id ${r.id}). It shows in the app (with a push reminder if they turned notifications on) and in their Google Calendar if they connected it.${note}`,
        effect: { kind: "refresh" },
      };
    }
    case "create_habit": {
      if (!s("title").trim()) return { result: "Error: give the habit a title." };
      const h = await data.createHabit(userId, { title: s("title").trim(), emoji: habitIcon(s("icon") || s("emoji"), s("title")), perWeek: Number(args.per_week) || 7 });
      return { result: `Habit created: ${h.title}.`, effect: { kind: "refresh" } };
    }
    case "open_page": {
      const path = s("path");
      if (!/^\/[a-z0-9/_-]*$/i.test(path)) return { result: "Error: not a page of the app." };
      return { result: `Opened ${path}.`, effect: { kind: "navigate", href: path } };
    }
    case "start_tutorial":
      return { result: "The tutorial is running on the user's screen now.", effect: { kind: "tour", name: s("name") || "app" } };
    case "guide": {
      const raw = Array.isArray(args.steps) ? (args.steps as Record<string, unknown>[]) : [];
      const steps = raw
        .slice(0, 6)
        .map((x) => ({ path: String(x.path ?? ""), target: String(x.target ?? ""), text: String(x.text ?? "").slice(0, 140) }))
        .filter((x) => /^[a-z0-9-]{2,40}$/.test(x.target) && (!x.path || /^\/[a-z0-9/_-]*$/i.test(x.path)));
      if (!steps.length) return { result: "Error: give at least one step with a known target." };
      return { result: `Guiding the user on screen (${steps.length} steps). Their chat panel is tucked away; reply with one short line.`, effect: { kind: "guide", steps } };
    }
    case "show_visual": {
      const n = (k: string, lo: number, hi: number, d: number) => Math.max(lo, Math.min(hi, Math.round(Number(args[k]) || d)));
      const title = s("title").slice(0, 60) || "Visual";
      const kind = s("kind");
      const visual: Visual | null =
        kind === "metronome"
          ? { kind, title, bpm: n("bpm", 30, 240, 80), beats: n("beats_per_bar", 1, 12, 4) }
          : kind === "breathing"
            ? { kind, title, inhale: n("inhale", 1, 15, 4), hold: n("hold", 0, 15, 0), exhale: n("exhale", 1, 15, 6), rounds: n("rounds", 1, 30, 5) }
            : kind === "timer"
              ? { kind, title, work: n("work", 5, 1800, 60), rest: n("rest", 0, 600, 15), rounds: n("rounds", 1, 30, 3) }
              : kind === "checklist"
                ? { kind, title, items: (Array.isArray(args.items) ? args.items : []).map((x) => String(x).slice(0, 80)).filter(Boolean).slice(0, 8) }
                : kind === "video" && /^https:\/\//.test(s("url"))
                  ? { kind, title, url: s("url") }
                  : null;
      if (!visual) return { result: "Error: unknown visual, or a video without an https URL." };
      return { result: `Showing the ${kind} on their screen now.`, effect: { kind: "visual", visual } };
    }
    case "fill_new_goal": {
      const hobby = s("hobby").trim().slice(0, 32);
      const target = s("target").trim().slice(0, 200);
      if (!hobby || target.length < 3) return { result: "Error: hobby and a goal of at least 3 characters are needed." };
      const LEVELS = ["Beginner", "Some experience", "Intermediate", "Advanced"];
      const MINUTES = [15, 20, 30, 45, 60, 90];
      const want = Number(args.minutes) || 30;
      const fill = {
        hobby,
        target,
        level: LEVELS.includes(s("level")) ? s("level") : "Beginner",
        weeks: Math.max(1, Math.min(26, Math.round(Number(args.weeks) || 8))),
        minutes: MINUTES.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)),
        perWeek: Math.max(1, Math.min(7, Math.round(Number(args.per_week) || 3))),
        build: true,
      };
      return { result: `The New goal form is filling itself in on screen and will build the plan (about 20 seconds). Tell them in one line to watch it happen.`, effect: { kind: "wizard", fill } };
    }
    default:
      return { result: `Error: unknown tool ${name}.` };
  }
}

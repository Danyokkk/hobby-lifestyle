import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { assistantMessage, assistantThread, db, newId, type ToolCallLog } from "@hobby/db";
import { userClock } from "../clock";
import { AIError, aiSettings, streamResponse, type InputItem } from "../ai/openai";
import { getSetting } from "../settings";
import * as data from "../data";
import { relevantKnowledge } from "./knowledge";
import { LESSON_TOOLS, NAV_TOOLS, TOOLS, runTool, toolLabel, type ClientEffect } from "./tools";

const MAX_ROUNDS = 5;

const PRODUCT = `Hobby Lifestyle helps people learn any hobby with an AI coach.
- Today: next session ("Start lesson"), today's sessions, goal countdowns, streak flame, level ring, daily habits.
- New goal (/new): pick a hobby (or name your own), say the goal (voice works), level, deadline, minutes, sessions per week, free times; the AI writes week-by-week milestones and a lesson for every session, placed in free time.
- Lesson mode (/lesson/<id>): full-screen live lesson: steps with a timer, tutorials, voice notes; finishing gives XP and confetti.
- Calendar (/calendar): day, week, month, agenda; drag a session in the week view to move it.
- Goals (/goals): milestones timeline, skill board (To learn → Practising → Mastered), session list; archive or delete a goal.
- Habits (/habits): tiny recurring habits with streaks and a heatmap. Stats (/stats): minutes per week, completion, heatmap, XP.
- Community (/community): XP leaderboard (opt out in Settings).
- Connections (/connections): one-click Google Calendar (two-way: moving or deleting the event in Google updates the plan); AI tools via MCP (ChatGPT, Claude, Gemini, Cursor, OpenClaw) and the hobby CLI with a personal token.
- Settings: profile, free time, theme, language, privacy (assistant learning opt-out), passkeys.
- XP: session 40 + 1 per minute, habit 10, mastered skill 25; a level is 250 XP. ⌘K opens search and commands.`;

function instructions(firstName: string, context: string, knowledge: string, extra: string, lang: string, today: string) {
  return `You are the Hobby Lifestyle Assistant: a warm, sharp hobby coach and product guide inside the Hobby Lifestyle app.
Speak to ${firstName} directly. Reply in the language they write in${lang === "ru" ? " (their app language is Russian: default to Russian and address them politely with «вы», like the app does)" : ""}. Today is ${today} (${new Date(`${today}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" })}).

How to answer:
- Short and concrete: 1-4 sentences or a tight list. Use **bold** sparingly. No headings. Never use emoji.
- When they ask you to change their plan, use the tools and do it, then confirm in one line. Ask only if something is truly ambiguous.
- Coaching questions: give specific technique, drills, numbers, and how to know it is working.
- "How do I…" / "help me…" / "where is…": call guide so the real buttons light up in orange one by one (e.g. connecting Google Calendar: nav-connections, then connect-google). Say what will happen in one line. start_tutorial is for a general tour of a page.
- New hobby or goal ("I want to learn…", "create a plan for…"): ask in ONE short message for what is missing (the goal in their words, level, by when) with defaults they can accept (Beginner, 8 weeks, 30 min, 3× a week). As soon as you have the hobby and the goal, call fill_new_goal: the form fills itself in on their screen and builds the plan. Do not just open /new.
- Never invent sessions or ids: call get_overview or list_sessions first.

The product:
${PRODUCT}

What you know about ${firstName} right now:
${context}
${knowledge ? `\nLearned from earlier conversations (use when relevant; it may override general knowledge):\n${knowledge}` : ""}
${extra ? `\nInstructions from the Hobby Lifestyle team:\n${extra}` : ""}`;
}

/** What the live coach needs to know about the lesson happening right now. */
async function lessonContext(userId: string, l: { sessionId: string; step: number; elapsed: number }): Promise<string> {
  const row = await data.getSession(userId, l.sessionId);
  if (!row) return "";
  const s = row.s;
  const steps = s.steps.length ? s.steps : [{ title: s.title, minutes: s.minutes, tip: s.detail }];
  const cur = steps[Math.min(l.step, steps.length - 1)]!;
  return `

LIVE LESSON: ${row.g.hobby}, "${s.title}" (week ${s.week}, ${s.minutes} min). They are practising right now, ${Math.round(l.elapsed / 60)} min in.
Steps: ${steps.map((x, i) => `${i + 1}. ${x.title} (${x.minutes} min)${i === Math.min(l.step, steps.length - 1) ? " ← NOW" : ""}`).join("; ")}.
Current step: "${cur.title}"${cur.tip ? ` — cue: ${cur.tip}` : ""}.
Tutorials attached: ${s.resources.map((r) => `${r.title} (${r.url})`).join("; ") || "none"}.
Be the coach at their side: 1-2 short sentences, one concrete cue or fix, warm and energising (they may be holding an instrument or mid-exercise). Use show_visual whenever seeing helps: a metronome for rhythm or tempo, a breathing pacer for calm, stretching or yoga, an interval timer for drills, a checklist for form cues, a video when they need to watch the technique (prefer the attached tutorials). Do not open other pages.`;
}

async function userContext(userId: string): Promise<string> {
  const d = await data.dashboard(userId);
  const goals = d.goals.map((g) => `- ${g.goal.hobby}: "${g.goal.target}" (id ${g.goal.id}), ${g.done}/${g.total} sessions done, deadline ${g.goal.deadline}`).join("\n");
  const next = d.next ? `Next session: "${d.next.s.title}" (${d.next.g.hobby}, id ${d.next.s.id}) on ${d.next.s.date} at ${d.next.s.start}, ${d.next.s.minutes} min.` : "No upcoming session.";
  return `Level ${d.level.level} (${d.profile.xp} XP), streak ${d.streak.current} days (best ${d.streak.best}).
Goals:\n${goals || "- none yet (suggest /new)"}
${next}
This week: ${d.week.done}/${d.week.planned} sessions done.
Habits: ${d.habits.map((h) => `${h.title}${h.days.includes(d.date) ? " (done today)" : ""}`).join("; ") || "none"}.`;
}

export type ChatEvent =
  | { type: "thread"; id: string }
  | { type: "delta"; text: string }
  | { type: "tool"; name: string; label: string }
  | { type: "effect"; effect: ClientEffect }
  | { type: "done"; messageId: string; latencyMs: number }
  | { type: "error"; message: string };

export async function* chat(opts: {
  userId: string;
  firstName: string;
  learnable: boolean;
  threadId?: string;
  message: string;
  page: string;
  voice: boolean;
  lesson?: { sessionId: string; step: number; elapsed: number };
  lang?: string;
  signal?: AbortSignal;
}): AsyncGenerator<ChatEvent> {
  const started = Date.now();
  const s = await aiSettings();
  let threadId = opts.threadId;
  if (threadId) {
    const [t] = await db().select().from(assistantThread).where(and(eq(assistantThread.id, threadId), eq(assistantThread.userId, opts.userId)));
    if (!t) threadId = undefined;
  }
  if (!threadId) {
    threadId = newId("th");
    await db().insert(assistantThread).values({ id: threadId, userId: opts.userId, title: opts.message.slice(0, 60) });
  }
  yield { type: "thread", id: threadId };

  const history = await db()
    .select()
    .from(assistantMessage)
    .where(eq(assistantMessage.threadId, threadId))
    .orderBy(desc(assistantMessage.createdAt))
    .limit(12);
  await db().insert(assistantMessage).values({
    id: newId("msg"),
    threadId,
    userId: opts.userId,
    role: "user",
    content: opts.message,
    page: opts.page,
    voice: opts.voice,
    learnable: opts.learnable,
  });

  const [context, knowledgeRows, extra, live, { date: today }] = await Promise.all([
    userContext(opts.userId),
    relevantKnowledge(opts.message).catch(() => []),
    getSetting<string>("assistant.instructions", ""),
    opts.lesson ? lessonContext(opts.userId, opts.lesson) : Promise.resolve(""),
    userClock(opts.userId),
  ]);
  // In a live lesson the coach stays on this screen: no page changes, but it can show visuals.
  const tools = live ? TOOLS.filter((t) => t.type !== "function" || !NAV_TOOLS.has(t.name)).concat(LESSON_TOOLS) : TOOLS;
  const knowledge = knowledgeRows.map((k) => `- [${k.kind}] ${k.title}: ${k.content}`).join("\n");

  const input: InputItem[] = [
    ...history
      .reverse()
      .map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), content: m.content })),
    { role: "user", content: `${opts.message}\n\n(The user is on page ${opts.page}${opts.voice ? ", speaking by voice: keep it brief and natural to read aloud" : ""}.)` },
  ];

  let answer = "";
  const toolLog: ToolCallLog[] = [];
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const calls: { call_id: string; name: string; arguments: string }[] = [];
      for await (const e of streamResponse({
        instructions: instructions(opts.firstName, context, knowledge, extra, opts.lang ?? "en", today) + live,
        input,
        tools,
        effort: s.assistantEffort,
        signal: opts.signal,
      })) {
        if (e.type === "delta") {
          answer += e.text;
          yield { type: "delta", text: e.text };
        } else if (e.type === "call") calls.push(e.call);
      }
      if (!calls.length) break;
      for (const call of calls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.arguments || "{}") as Record<string, unknown>;
        } catch {
          /* bad arguments: the tool reports the error */
        }
        yield { type: "tool", name: call.name, label: toolLabel(call.name, args, opts.lang) };
        const { result, effect } = await runTool(opts.userId, call.name, args);
        if (effect) yield { type: "effect", effect };
        toolLog.push({ name: call.name, args, result });
        input.push({ type: "function_call", call_id: call.call_id, name: call.name, arguments: call.arguments });
        input.push({ type: "function_call_output", call_id: call.call_id, output: result });
      }
    }
  } catch (err) {
    const message = err instanceof AIError ? err.message : "The assistant could not answer right now.";
    yield { type: "error", message };
    answer = answer || `(${message})`;
  }

  const messageId = newId("msg");
  const latencyMs = Date.now() - started;
  await db().insert(assistantMessage).values({
    id: messageId,
    threadId,
    userId: opts.userId,
    role: "assistant",
    content: answer || "Done.",
    toolCalls: toolLog,
    page: opts.page,
    latencyMs,
    model: s.model,
    learnable: opts.learnable,
  });
  await db().update(assistantThread).set({ updatedAt: new Date() }).where(eq(assistantThread.id, threadId));
  yield { type: "done", messageId, latencyMs };
}

export async function threadMessages(userId: string, threadId: string) {
  return db()
    .select({ id: assistantMessage.id, role: assistantMessage.role, content: assistantMessage.content, toolCalls: assistantMessage.toolCalls, rating: assistantMessage.rating })
    .from(assistantMessage)
    .where(and(eq(assistantMessage.threadId, threadId), eq(assistantMessage.userId, userId)))
    .orderBy(asc(assistantMessage.createdAt));
}

export async function rateMessage(userId: string, messageId: string, rating: -1 | 0 | 1) {
  await db()
    .update(assistantMessage)
    .set({ rating, reviewed: false })
    .where(and(eq(assistantMessage.id, messageId), eq(assistantMessage.userId, userId)));
}

import "server-only";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { assistantKnowledge, assistantMessage, assistantReview, assistantThread, db, event, goal, practice, profile, user } from "@hobby/db";
import { env } from "@hobby/config/env";
import { getSetting } from "./settings";

export async function adminOverview() {
  const day = new Date(Date.now() - 86_400_000);
  const week = new Date(Date.now() - 7 * 86_400_000);
  const one = async <T,>(q: Promise<T[]>) => (await q)[0];
  const [users, demos, newUsers, msgs24, msgsWeek, rated, latency, knowledge, goals, sessionsDone] = await Promise.all([
    one(db().select({ n: sql<number>`count(*)::int` }).from(user).where(eq(user.isDemo, false))),
    one(db().select({ n: sql<number>`count(*)::int` }).from(user).where(eq(user.isDemo, true))),
    one(db().select({ n: sql<number>`count(*)::int` }).from(user).where(and(eq(user.isDemo, false), gte(user.createdAt, week)))),
    one(db().select({ n: sql<number>`count(*)::int` }).from(assistantMessage).where(and(eq(assistantMessage.role, "user"), gte(assistantMessage.createdAt, day)))),
    one(db().select({ n: sql<number>`count(*)::int` }).from(assistantMessage).where(and(eq(assistantMessage.role, "user"), gte(assistantMessage.createdAt, week)))),
    one(
      db()
        .select({ up: sql<number>`count(*) filter (where ${assistantMessage.rating} = 1)::int`, down: sql<number>`count(*) filter (where ${assistantMessage.rating} = -1)::int` })
        .from(assistantMessage),
    ),
    one(db().select({ avg: sql<number>`coalesce(avg(${assistantMessage.latencyMs}),0)::int` }).from(assistantMessage).where(and(eq(assistantMessage.role, "assistant"), gte(assistantMessage.createdAt, week)))),
    one(
      db()
        .select({
          active: sql<number>`count(*) filter (where ${assistantKnowledge.status}='active')::int`,
          pending: sql<number>`count(*) filter (where ${assistantKnowledge.status}='pending')::int`,
          uses: sql<number>`coalesce(sum(${assistantKnowledge.uses}),0)::int`,
        })
        .from(assistantKnowledge),
    ),
    one(db().select({ n: sql<number>`count(*)::int` }).from(goal)),
    one(db().select({ n: sql<number>`count(*)::int` }).from(practice).where(eq(practice.status, "done"))),
  ]);
  const perDay = await db()
    .select({ day: sql<string>`to_char(date_trunc('day', ${assistantMessage.createdAt}), 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
    .from(assistantMessage)
    .where(and(eq(assistantMessage.role, "user"), gte(assistantMessage.createdAt, new Date(Date.now() - 14 * 86_400_000))))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  return {
    users: users?.n ?? 0,
    demos: demos?.n ?? 0,
    newUsers: newUsers?.n ?? 0,
    msgs24: msgs24?.n ?? 0,
    msgsWeek: msgsWeek?.n ?? 0,
    up: rated?.up ?? 0,
    down: rated?.down ?? 0,
    latency: latency?.avg ?? 0,
    knowledge: knowledge ?? { active: 0, pending: 0, uses: 0 },
    goals: goals?.n ?? 0,
    sessionsDone: sessionsDone?.n ?? 0,
    perDay,
  };
}

export async function liveConversations(limit = 25) {
  const threads = await db()
    .select({ id: assistantThread.id, title: assistantThread.title, updatedAt: assistantThread.updatedAt, userName: user.name, isDemo: user.isDemo })
    .from(assistantThread)
    .innerJoin(user, eq(user.id, assistantThread.userId))
    .orderBy(desc(assistantThread.updatedAt))
    .limit(limit);
  const out = [];
  for (const t of threads) {
    const messages = await db()
      .select({ id: assistantMessage.id, role: assistantMessage.role, content: assistantMessage.content, toolCalls: assistantMessage.toolCalls, rating: assistantMessage.rating, latencyMs: assistantMessage.latencyMs, voice: assistantMessage.voice, page: assistantMessage.page, learnable: assistantMessage.learnable, reviewed: assistantMessage.reviewed, createdAt: assistantMessage.createdAt })
      .from(assistantMessage)
      .where(eq(assistantMessage.threadId, t.id))
      .orderBy(assistantMessage.createdAt)
      .limit(40);
    out.push({ ...t, messages: messages.map((m) => (m.learnable ? m : { ...m, content: "(private: this user opted out of learning)" })) });
  }
  return out;
}

export async function knowledgeList() {
  return db().select().from(assistantKnowledge).orderBy(desc(assistantKnowledge.updatedAt)).limit(200);
}

/** When the automatic reviewer last checked, and what it did. */
export async function reviewerHeartbeat() {
  return getSetting<{ at: string; outcome: string } | null>("learning.lastCheck", null);
}

export async function reviews() {
  return db().select().from(assistantReview).orderBy(desc(assistantReview.startedAt)).limit(20);
}

export async function recentUsers() {
  return db()
    .select({ id: user.id, name: user.name, email: user.email, isDemo: user.isDemo, createdAt: user.createdAt, xp: profile.xp, learning: profile.assistantLearning })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .orderBy(desc(user.createdAt))
    .limit(60);
}

export async function aiAdminSettings() {
  const e = env();
  return {
    model: await getSetting("ai.model", e.MODEL),
    assistantEffort: await getSetting("ai.assistantEffort", e.ASSISTANT_REASONING_EFFORT),
    plannerEffort: await getSetting("ai.plannerEffort", e.PLAN_REASONING_EFFORT),
    baseUrl: await getSetting("ai.baseUrl", e.OPENAI_BASE_URL),
    autoApprove: await getSetting<number>("learning.autoApprove", 0.75),
    minBatch: await getSetting<number>("learning.minBatch", 6),
    instructions: await getSetting("assistant.instructions", ""),
  };
}

/**
 * Is the product goal met? From the anonymous events and the plan itself, for the last 7 days: onboarding
 * finished, sessions planned vs practised (by their planned day), and how often the coach is used.
 */
export async function goalMetrics() {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const fromDay = since.toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const [events, plan] = await Promise.all([
    db()
      .select({
        name: event.name,
        n: sql<number>`count(*)::int`,
        sum: sql<number>`coalesce(sum((${event.props}->>'count')::int), 0)::int`,
        voice: sql<number>`count(*) filter (where ${event.props}->>'mode' = 'voice')::int`,
        skipped: sql<number>`coalesce(avg((${event.props}->>'skipped')::numeric), 0)::float`,
        ms: sql<number>`coalesce(avg((${event.props}->>'ms')::numeric), 0)::float`,
      })
      .from(event)
      .where(gte(event.at, since))
      .groupBy(event.name),
    db()
      .select({
        planned: sql<number>`count(*)::int`,
        done: sql<number>`count(*) filter (where ${practice.status} = 'done')::int`,
      })
      .from(practice)
      .where(and(gte(practice.date, fromDay), lte(practice.date, today))),
  ]);
  const by = (n: string) => events.find((e) => e.name === n);
  const onboarding = by("onboarding_completed");
  const used = by("assistant_used");
  const p = plan[0] ?? { planned: 0, done: 0 };
  return {
    onboarding: onboarding?.n ?? 0,
    onboardingSeconds: Math.round((onboarding?.ms ?? 0) / 1000),
    onboardingSkipped: Math.round((onboarding?.skipped ?? 0) * 10) / 10,
    planned: p.planned,
    done: p.done,
    rate: p.planned ? Math.round((p.done / p.planned) * 100) : null,
    rescheduled: by("session_rescheduled")?.sum ?? 0,
    assistant: used?.n ?? 0,
    voice: used?.n ? Math.round(((used.voice ?? 0) / used.n) * 100) : 0,
    actions: by("assistant_action")?.n ?? 0,
  };
}

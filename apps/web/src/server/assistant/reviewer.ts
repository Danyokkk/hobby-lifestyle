import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { assistantKnowledge, assistantMessage, assistantReview, db, newId } from "@hobby/db";
import { aiSettings, completeText } from "../ai/openai";
import { getSetting } from "../settings";

/**
 * The learning loop. Runs by itself (every few minutes, see ../jobs.ts) and on demand from /admin:
 * reads conversations nobody has reviewed yet (only from users who allow learning), and asks the
 * AI to turn them into reusable knowledge (FAQ answers, coaching tips, corrections of wrong answers)
 * and product insights. Confident entries go live at once; the rest wait for an admin.
 */

// Tolerant parsing: over-long text is trimmed and a bad entry is dropped, never the whole run.
const text = (max: number) => z.string().catch("").transform((v) => v.trim().slice(0, max));
const knowledgeItem = z.object({
  kind: z.enum(["faq", "tip", "correction", "insight"]),
  title: text(120).pipe(z.string().min(3)),
  content: text(900).pipe(z.string().min(10)),
  tags: z.array(z.string()).catch([]).transform((t) => t.slice(0, 6).map((x) => x.slice(0, 30))),
  confidence: z.coerce.number().catch(0.5).transform((c) => Math.min(1, Math.max(0, c))),
  updates: z.string().nullish().catch(null),
});
const insightItem = z.object({
  topic: text(80).pipe(z.string().min(1)),
  count: z.coerce.number().catch(1).transform((c) => Math.min(999, Math.max(1, Math.round(c)))),
  note: text(300),
});
function parseReview(raw: unknown) {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  const keep = <T,>(schema: z.ZodType<T>, items: unknown[]) => items.flatMap((i) => {
    const r = schema.safeParse(i);
    return r.success ? [r.data] : [];
  });
  return {
    summary: text(600).parse(o.summary ?? ""),
    insights: keep(insightItem, list(o.insights)).slice(0, 8),
    knowledge: keep(knowledgeItem, list(o.knowledge)).slice(0, 12),
  };
}

const REVIEW_INSTRUCTIONS = `You improve the Hobby Lifestyle Assistant (an AI hobby coach inside a web app) by studying real conversations.
From the transcripts, extract:
1. knowledge: reusable entries the assistant should remember for future users:
   - "faq": a question several users ask + the best concise answer (product how-to or hobby coaching).
   - "tip": a concrete, correct coaching technique that worked well.
   - "correction": where the assistant was wrong, unhelpful or got a thumbs-down: the right answer.
   - "insight": a pattern about what users want (feature requests, confusions) for the product team.
   Only general, reusable knowledge. Never include personal data (names, emails, exact schedules).
   Set "updates" to an existing entry id when you refine it instead of creating a duplicate.
   confidence: 0.9+ only when clearly correct and useful to many users.
2. insights: up to 8 topics with how many messages touched them and a one-line note.
3. summary: 2-3 sentences on how the assistant is doing.
Reply with one JSON object only: {"summary":"","insights":[...],"knowledge":[...]}`;

let running = false;

export async function runReview(opts: { force?: boolean } = {}) {
  if (running) return { skipped: "already running" };
  running = true;
  const reviewId = newId("rev");
  try {
    const s = await aiSettings();
    if (!s.key) return { skipped: "AI not configured" };
    const pending = await db()
      .select()
      .from(assistantMessage)
      .where(and(eq(assistantMessage.reviewed, false), eq(assistantMessage.learnable, true)))
      .orderBy(asc(assistantMessage.createdAt))
      .limit(240);
    const minBatch = opts.force ? 1 : await getSetting<number>("learning.minBatch", 6);
    if (pending.length < minBatch) return { skipped: `waiting for ${minBatch} new messages (${pending.length} so far)` };

    await db().insert(assistantReview).values({ id: reviewId, messages: pending.length });
    const threads = new Map<string, typeof pending>();
    for (const m of pending) threads.set(m.threadId, [...(threads.get(m.threadId) ?? []), m]);
    const transcript = [...threads.values()]
      .map((msgs, i) =>
        `### Conversation ${i + 1}\n` +
        msgs
          .map((m) => `${m.role === "user" ? "User" : "Assistant"}${m.rating === -1 ? " [thumbs DOWN]" : m.rating === 1 ? " [thumbs up]" : ""}${m.toolCalls.length ? ` [used ${m.toolCalls.map((t) => t.name).join(", ")}]` : ""}: ${m.content.slice(0, 700)}`)
          .join("\n"),
      )
      .join("\n\n")
      .slice(0, 60_000);
    const existing = await db()
      .select({ id: assistantKnowledge.id, kind: assistantKnowledge.kind, title: assistantKnowledge.title })
      .from(assistantKnowledge)
      .where(sql`${assistantKnowledge.status} <> 'disabled'`)
      .orderBy(desc(assistantKnowledge.uses))
      .limit(80);

    const reply = await completeText({
      instructions: REVIEW_INSTRUCTIONS,
      input: `Existing knowledge (id | kind | title):\n${existing.map((e) => `${e.id} | ${e.kind} | ${e.title}`).join("\n") || "(none yet)"}\n\nNew conversations:\n${transcript}`,
      effort: "low",
    });
    const json = reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new Error(`The reviewer did not answer in JSON: ${reply.slice(0, 160)}`);
    }
    const parsed = { data: parseReview(raw) };
    const threshold = await getSetting<number>("learning.autoApprove", 0.75);
    let created = 0;
    let updated = 0;
    for (const k of parsed.data.knowledge) {
      const status = k.kind === "insight" ? "active" : k.confidence >= threshold ? "active" : "pending";
      if (k.updates && existing.some((e) => e.id === k.updates)) {
        await db()
          .update(assistantKnowledge)
          .set({ content: k.content, title: k.title, tags: k.tags, confidence: k.confidence, evidence: sql`${assistantKnowledge.evidence} + 1` })
          .where(eq(assistantKnowledge.id, k.updates));
        updated++;
      } else {
        await db().insert(assistantKnowledge).values({ id: newId("kn"), kind: k.kind, title: k.title, content: k.content, tags: k.tags, confidence: k.confidence, status });
        created++;
      }
    }
    await db()
      .update(assistantMessage)
      .set({ reviewed: true })
      .where(inArray(assistantMessage.id, pending.map((m) => m.id)));
    await db()
      .update(assistantReview)
      .set({ finishedAt: new Date(), created, updated, summary: parsed.data.summary, insights: parsed.data.insights })
      .where(eq(assistantReview.id, reviewId));
    return { reviewed: pending.length, created, updated };
  } catch (err) {
    await db()
      .update(assistantReview)
      .set({ finishedAt: new Date(), ok: false, summary: err instanceof Error ? err.message : "Review failed" })
      .where(eq(assistantReview.id, reviewId))
      .catch(() => {});
    return { error: err instanceof Error ? err.message : "Review failed" };
  } finally {
    running = false;
  }
}

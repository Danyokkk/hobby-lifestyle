import { z } from "zod";
import { logAction } from "@/server/activity";
import { currentProfile, currentUser } from "@/lib/session";
import { chat, savedThread } from "@/server/assistant/chat";
import { track } from "@/server/analytics";
import { cleanScreen } from "@/server/assistant/guard";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const body = z.object({
  message: z.string().trim().min(1).max(1500),
  threadId: z.string().max(60).optional(),
  page: z.string().max(200).default("/"),
  voice: z.boolean().default(false),
  /** Voice conversation: they talked over the reply; what they had heard of it so far. */
  interrupted: z.string().max(600).optional(),
  /** Voice conversation: they are saying goodbye, which ends it. */
  goodbye: z.boolean().optional(),
  /** What is on screen: element ids the coach can point at (checked again on the server). */
  screen: z.array(z.object({ id: z.string().max(48), label: z.string().max(120) })).max(60).default([]),
  /** Sent from lesson mode: the assistant becomes a live coach for this lesson. */
  lesson: z.object({ sessionId: z.string().max(60), step: z.number().int().min(0).max(50), elapsed: z.number().int().min(0).max(86400) }).optional(),
});

/** The saved conversation, so the chat opens where they left it (after a reload, on another page or device). */
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const url = new URL(req.url);
  const threadId = (url.searchParams.get("thread") ?? "").slice(0, 60) || undefined;
  const scope = (url.searchParams.get("scope") ?? "app").slice(0, 200);
  const profile = await currentProfile(u.id);
  const saved = await savedThread(u.id, { threadId, scope }, profile.lang).catch(() => null);
  return Response.json(saved ?? { threadId: null, messages: [] }, { headers: { "cache-control": "no-store" } });
}

/** The assistant: streams JSON lines (thread, delta, tool, effect, done, error). Every turn is logged. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Write a message of up to 1,500 characters." }, { status: 400 });
  const profile = await currentProfile(u.id);
  void logAction(u.id, "coach_message", { mode: parsed.data.voice ? "voice" : "text", lesson: Boolean(parsed.data.lesson), ...(parsed.data.interrupted !== undefined ? { interrupted: true } : {}), ...(parsed.data.goodbye ? { goodbye: true } : {}) });
  track("assistant_used", { mode: parsed.data.voice ? "voice" : "text", lesson: Boolean(parsed.data.lesson), lang: profile.lang === "ru" ? "ru" : "en" });
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of chat({
          userId: u.id,
          firstName: u.name.split(" ")[0] ?? u.name,
          learnable: profile.assistantLearning,
          threadId: parsed.data.threadId,
          message: parsed.data.message,
          page: parsed.data.page,
          voice: parsed.data.voice,
          interrupted: parsed.data.interrupted,
          goodbye: parsed.data.goodbye,
          screen: cleanScreen(parsed.data.screen),
          lesson: parsed.data.lesson,
          lang: profile.lang,
          signal: req.signal,
        })) {
          if (ev.type === "tool") track("assistant_action", { tool: String((ev as { name?: string }).name ?? "unknown").slice(0, 32) });
          controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
        }
      } catch {
        controller.enqueue(encoder.encode(JSON.stringify({ type: "error", message: "The assistant stopped." }) + "\n"));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}

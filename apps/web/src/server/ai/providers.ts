import "server-only";
import { env } from "@hobby/config/env";
import { aiReason, aiSettings, streamResponse, AIError, CoachRefusal, type InputItem, type StreamEvent, type ToolDef } from "./openai";
import { streamClaude } from "./claude";
import { ProviderError, streamChat, type ChatProvider } from "./chat-completions";
import { coolDown, coolingFor, peek, take } from "./limits";

/**
 * Who answers the coach, in order. Claude first when its key is set (the owner chose to pay for the smartest
 * model), then the free providers; OpenAI last, only when its key is set.
 * Each has a requests-per-minute guard a little under its free limit, so we move on before a 429.
 */
export type CoachProvider =
  | (ChatProvider & { api: "chat"; label: string; rpm: number })
  | { id: "openai"; api: "responses"; label: string; model: string; rpm: number }
  | { id: "claude"; api: "claude"; label: string; model: string; rpm: number };

const PER_MINUTE: Record<string, number> = { claude: 50, groq: 25, openrouter: 16, gemini: 10, openai: 60 };

export async function coachProviders(): Promise<CoachProvider[]> {
  const e = env();
  const all: CoachProvider[] = [];
  if (e.ANTHROPIC_API_KEY) all.push({ id: "claude", api: "claude", label: "Claude", model: e.ANTHROPIC_MODEL, rpm: PER_MINUTE.claude! });
  if (e.GROQ_API_KEY) {
    const oss = e.GROQ_MODEL.startsWith("openai/gpt-oss");
    all.push({
      id: "groq",
      api: "chat",
      label: "Groq",
      baseUrl: "https://api.groq.com/openai/v1",
      key: e.GROQ_API_KEY,
      model: e.GROQ_MODEL,
      // Low effort: the coach answers in about a second; its thinking is not sent back to us.
      extra: oss ? { reasoning_effort: "low", include_reasoning: false } : {},
      rpm: PER_MINUTE.groq!,
    });
  }
  if (e.OPENROUTER_API_KEY) {
    all.push({
      id: "openrouter",
      api: "chat",
      label: "OpenRouter",
      baseUrl: "https://openrouter.ai/api/v1",
      key: e.OPENROUTER_API_KEY,
      model: e.OPENROUTER_MODEL,
      headers: { "HTTP-Referer": e.PUBLIC_URL, "X-Title": "Hobby Lifestyle" },
      rpm: PER_MINUTE.openrouter!,
    });
  }
  if (e.GEMINI_API_KEY && e.AI_ALLOW_GEMINI === "1") {
    all.push({
      id: "gemini",
      api: "chat",
      label: "Gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      key: e.GEMINI_API_KEY,
      model: e.GEMINI_MODEL,
      rpm: PER_MINUTE.gemini!,
    });
  }
  if (e.OPENAI_API_KEY) {
    const s = await aiSettings();
    all.push({ id: "openai", api: "responses", label: "OpenAI", model: s.model, rpm: PER_MINUTE.openai! });
  }
  const order = e.AI_PROVIDERS.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!order.length) return all;
  return [...all].sort((a, b) => rank(order, a.id) - rank(order, b.id));
}

const rank = (order: string[], id: string) => (order.includes(id) ? order.indexOf(id) : order.length);

/** Nobody could answer: every provider is resting, over its limit, or none is set up. */
export class CoachBusy extends AIError {
  constructor(
    readonly retryAfter: number,
    readonly configured: boolean,
    /** Why the last provider failed (safe text), for the server log and the notice. */
    readonly reason = "",
  ) {
    super(configured ? "The free AI is busy right now." : "The AI coach is not set up on this server.");
  }
}

export type CoachStreamEvent = StreamEvent | { type: "provider"; id: string; model: string };

/**
 * One model turn with fallback: if a provider is busy or down before it has said anything, the next one
 * answers. Once words are streaming, an error is passed on (the person already sees a partial answer).
 */
export async function* streamCoach(opts: {
  instructions: string;
  /** A shorter prompt for small free models (Chat Completions providers). */
  compactInstructions?: string;
  input: InputItem[];
  tools: ToolDef[];
  effort?: string;
  signal?: AbortSignal;
}): AsyncGenerator<CoachStreamEvent> {
  const providers = await coachProviders();
  let wait = 0;
  let reason = "";
  for (const p of providers) {
    const resting = coolingFor(p.id);
    if (resting) {
      wait = wait ? Math.min(wait, resting) : resting;
      continue;
    }
    if (!peek(`provider:${p.id}`, p.rpm, 60_000)) {
      wait = wait ? Math.min(wait, 20) : 20;
      continue;
    }
    take(`provider:${p.id}`, p.rpm, 60_000);
    let said = false;
    try {
      yield { type: "provider", id: p.id, model: p.model };
      const stream =
        p.api === "chat"
          ? streamChat(p, { instructions: opts.compactInstructions ?? opts.instructions, input: opts.input, tools: opts.tools, signal: opts.signal })
          : p.api === "claude"
            ? streamClaude({ instructions: opts.instructions, input: opts.input, tools: opts.tools, effort: opts.effort, signal: opts.signal })
            : streamResponse({ instructions: opts.instructions, input: opts.input, tools: opts.tools, effort: opts.effort, signal: opts.signal });
      for await (const e of stream) {
        if (e.type === "delta" || e.type === "call") said = true;
        yield e;
      }
      return;
    } catch (err) {
      // A refusal is an answer: asking another model the same thing would only look for a yes.
      if (opts.signal?.aborted || said || err instanceof CoachRefusal) throw err;
      // Before any words, every failure moves on: the next provider, then the offline coach. A provider that
      // refuses outright (a bad key or model) rests longer than a busy one, so it is not asked every message.
      const retry = err instanceof ProviderError ? err.retryable : /busy|timed? ?out|5\d\d/i.test(String((err as Error)?.message));
      const after = err instanceof ProviderError && retry ? err.retryAfter : retry ? 30 : 120;
      reason = `${p.id}: ${aiReason(err)}`;
      console.error(`[coach] ${reason}`);
      coolDown(p.id, after);
      wait = wait ? Math.min(wait, after) : after;
    }
  }
  throw new CoachBusy(wait || 30, providers.length > 0, reason);
}

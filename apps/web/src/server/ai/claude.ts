import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@hobby/config/env";
import { AIError, CoachRefusal, type InputItem, type StreamEvent, type ToolDef } from "./openai";
import { ProviderError } from "./chat-completions";

/**
 * Claude for the coach (optional, paid: ANTHROPIC_API_KEY). It speaks the same events as the other
 * providers, so the coach does not care who answers. Thinking stays on (it cannot be turned off on the
 * current models); a low effort keeps chat replies quick.
 */

type Msg = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlockParam;

/** Models that take server-side refusal fallbacks; "default" picks the fallback by refusal category. */
const FALLBACK_MODELS = /^claude-(opus-5(-5)?|sonnet-5-5|fable-5-[12])$/;
/** Older models that reject the effort setting. */
const NO_EFFORT = /haiku-4|sonnet-4-5|claude-3/;
const EFFORTS = new Set(["low", "medium", "high", "xhigh", "max"]);

let client: Anthropic | null = null;
function anthropic(key: string): Anthropic {
  // One quick retry for a blip; after that the next provider answers, which is faster than waiting.
  client ??= new Anthropic({ apiKey: key, maxRetries: 1, timeout: 60_000 });
  return client;
}

/** Tool-call ids from other providers, in the characters Claude accepts. */
const toolId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "call";

/**
 * Responses-style input as Claude messages. Calls and their results are paired; a turn Claude made itself
 * (raw: its thinking and tool blocks) goes back exactly as it came, which tool use with thinking requires.
 */
export function toClaudeMessages(input: InputItem[]): Msg[] {
  const out: Msg[] = [];
  const push = (role: "user" | "assistant", blocks: Block[]) => {
    const last = out[out.length - 1];
    if (last && last.role === role && Array.isArray(last.content)) last.content.push(...blocks);
    else out.push({ role, content: [...blocks] });
  };
  const sent = new Set<unknown>();
  for (const item of input) {
    if ("role" in item) {
      if (!item.content.trim()) continue;
      push(item.role === "assistant" ? "assistant" : "user", [{ type: "text", text: item.content }]);
    } else if (item.type === "function_call") {
      if (Array.isArray(item.raw)) {
        // One turn can hold several calls; its blocks are sent once.
        if (sent.has(item.raw)) continue;
        sent.add(item.raw);
        push("assistant", item.raw as Block[]);
      } else {
        let args: unknown = {};
        try {
          args = JSON.parse(item.arguments || "{}");
        } catch {
          /* the tool already reported the bad arguments */
        }
        push("assistant", [{ type: "tool_use", id: toolId(item.call_id), name: item.name, input: args }]);
      }
    } else {
      push("user", [{ type: "tool_result", tool_use_id: toolId(item.call_id), content: item.output }]);
    }
  }
  // The conversation starts with the person (history can be cut just after one of their messages).
  while (out[0]?.role === "assistant") out.shift();
  return out;
}

/** Function tools in Claude's shape. Hosted web search is OpenAI's and is left out. */
export function toClaudeTools(tools: ToolDef[] = []): Anthropic.Beta.BetaTool[] {
  return tools.flatMap((t) =>
    t.type === "function"
      ? [{ name: t.name, description: t.description, input_schema: t.parameters as Anthropic.Beta.BetaTool.InputSchema, eager_input_streaming: true }]
      : [],
  );
}

function providerError(err: unknown): AIError {
  if (err instanceof AIError) return err;
  if (err instanceof Anthropic.APIError) {
    const status = err.status ?? 0;
    const after = Number(err.headers?.get("retry-after"));
    const e = new ProviderError(status === 429 || status === 529 ? "Claude is busy right now." : err.message, status, Number.isFinite(after) && after > 0 ? Math.min(3600, Math.ceil(after)) : 30);
    e.code = (err.error as { error?: { type?: string } } | undefined)?.error?.type || `http_${status}`;
    return e;
  }
  // A dropped connection, or a tool input that could not be read: the next provider is worth a try.
  return new ProviderError(String((err as Error)?.message ?? err).slice(0, 200), 0, 30);
}

const MODEL_ONLY = new Set(["thinking", "redacted_thinking", "tool_use", "server_tool_use"]);

export async function* streamClaude(opts: { instructions: string; input: InputItem[]; tools?: ToolDef[]; effort?: string; signal?: AbortSignal }): AsyncGenerator<StreamEvent> {
  const e = env();
  if (!e.ANTHROPIC_API_KEY) throw new AIError("Claude is not set up (ANTHROPIC_API_KEY is empty).");
  const model = e.ANTHROPIC_MODEL;
  const tools = toClaudeTools(opts.tools);
  const effort = (EFFORTS.has(opts.effort ?? "") ? opts.effort : "low") as Anthropic.Beta.BetaOutputConfig["effort"];
  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = anthropic(e.ANTHROPIC_API_KEY).beta.messages.stream(
      {
        model,
        max_tokens: 16000,
        system: opts.instructions,
        messages: toClaudeMessages(opts.input),
        ...(tools.length ? { tools } : {}),
        ...(NO_EFFORT.test(model) ? {} : { output_config: { effort } }),
        // A refused answer is retried on a fallback model inside the same call.
        ...(FALLBACK_MODELS.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
        // The rules, tools and earlier rounds of this answer are read from the cache on the next round.
        cache_control: { type: "ephemeral" },
      },
      { signal: opts.signal },
    );
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield { type: "delta", text: ev.delta.text };
    }
    message = await stream.finalMessage();
  } catch (err) {
    throw providerError(err);
  }

  if (message.stop_reason === "refusal") throw new CoachRefusal();
  // After a fallback mid-answer, only the blocks after the last switch count; earlier model-only blocks are not sent back.
  const content = message.content;
  const cut = content.map((b) => b.type as string).lastIndexOf("fallback");
  const raw = cut < 0 ? content : content.filter((b, i) => i > cut || !MODEL_ONLY.has(b.type));
  const uses = content.slice(cut + 1).filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
  // An action cut off at the length limit may look complete; it is not run.
  if (uses.length && message.stop_reason === "max_tokens") throw new ProviderError("Claude's answer was cut off before an action finished.", 0, 5);
  for (const u of uses) yield { type: "call", call: { call_id: u.id, name: u.name, arguments: JSON.stringify(u.input ?? {}), raw } };
  yield { type: "done", id: message.id, usage: { input_tokens: message.usage.input_tokens, output_tokens: message.usage.output_tokens } };
}

import "server-only";
import { AIError, type FunctionCall, type InputItem, type StreamEvent, type ToolDef } from "./openai";

/**
 * Streaming client for OpenAI-compatible Chat Completions (Groq, OpenRouter, Gemini's OpenAI endpoint).
 * It speaks the same events as the Responses client, so the coach does not care which provider answers.
 */

export type ChatProvider = {
  id: string;
  baseUrl: string;
  key: string;
  model: string;
  /** Extra request fields for this provider (reasoning effort and the like). */
  extra?: Record<string, unknown>;
  headers?: Record<string, string>;
};

/** A provider error that says whether another provider is worth trying. */
export class ProviderError extends AIError {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter: number,
  ) {
    super(message);
  }
  /** Rate limits, outages and timeouts: try the next provider. A bad request would fail there too. */
  get retryable() {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** Responses-style input (with function calls and their outputs) as Chat Completions messages. */
export function toChatMessages(instructions: string, input: InputItem[] | string): ChatMessage[] {
  const out: ChatMessage[] = [{ role: "system", content: instructions }];
  const items = typeof input === "string" ? [{ role: "user" as const, content: input }] : input;
  for (const item of items) {
    if ("role" in item) {
      if (item.role === "assistant") out.push({ role: "assistant", content: item.content });
      else if (item.role === "user") out.push({ role: "user", content: item.content });
      else out.push({ role: "system", content: item.content });
    } else if (item.type === "function_call") {
      // Consecutive calls of one turn belong to one assistant message.
      const last = out[out.length - 1];
      const call = { id: item.call_id, type: "function" as const, function: { name: item.name, arguments: item.arguments || "{}" } };
      if (last && last.role === "assistant" && last.tool_calls) last.tool_calls.push(call);
      else out.push({ role: "assistant", content: null, tool_calls: [call] });
    } else {
      out.push({ role: "tool", tool_call_id: item.call_id, content: item.output });
    }
  }
  return out;
}

/** Function tools in the Chat Completions shape. Hosted tools (web search) are OpenAI-only and dropped. */
export function toChatTools(tools: ToolDef[] = []) {
  return tools.flatMap((t) => (t.type === "function" ? [{ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.parameters } }] : []));
}

function retryAfterSeconds(res: Response): number {
  const raw = res.headers.get("retry-after");
  const n = raw ? Number(raw) : NaN;
  if (Number.isFinite(n)) return Math.max(1, Math.min(3600, Math.ceil(n)));
  const date = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(date) ? Math.max(1, Math.ceil((date - Date.now()) / 1000)) : 20;
}

export async function* streamChat(
  p: ChatProvider,
  opts: { instructions: string; input: InputItem[] | string; tools?: ToolDef[]; maxOutputTokens?: number; signal?: AbortSignal },
): AsyncGenerator<StreamEvent> {
  const tools = toChatTools(opts.tools);
  const body: Record<string, unknown> = {
    model: p.model,
    messages: toChatMessages(opts.instructions, opts.input),
    stream: true,
    max_completion_tokens: opts.maxOutputTokens ?? 700,
    ...p.extra,
  };
  if (tools.length) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  let res: Response;
  try {
    res = await fetch(`${p.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${p.key}`, ...p.headers },
      body: JSON.stringify(body),
      signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(45_000)]) : AbortSignal.timeout(45_000),
    });
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    throw new ProviderError("The AI service did not answer in time.", 0, 15);
  }
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    let message = `The AI service answered ${res.status}.`;
    try {
      const j = JSON.parse(text) as { error?: { message?: string } | string };
      message = (typeof j.error === "string" ? j.error : j.error?.message) ?? message;
    } catch {
      /* not JSON */
    }
    // Never pass a provider's raw error to the person: it may name the key or the account.
    console.warn(`[ai:${p.id}] ${res.status}: ${message.slice(0, 200)}`);
    throw new ProviderError(res.status === 429 ? "The free AI is busy right now." : "The AI service could not answer.", res.status, res.status === 429 ? retryAfterSeconds(res) : 15);
  }

  // Tool calls arrive in pieces, keyed by index; some providers send them whole in one chunk.
  const calls = new Map<number, FunctionCall>();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data) continue;
      if (data === "[DONE]") {
        finished = true;
        continue;
      }
      let chunk: { choices?: { delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] }; finish_reason?: string | null }[]; error?: { message?: string } };
      try {
        chunk = JSON.parse(data);
      } catch {
        continue;
      }
      if (chunk.error) throw new ProviderError("The AI service stopped mid-answer.", 502, 15);
      const choice = chunk.choices?.[0];
      const delta = choice?.delta;
      if (delta?.content) yield { type: "delta", text: delta.content };
      for (const tc of delta?.tool_calls ?? []) {
        const i = tc.index ?? calls.size;
        const cur = calls.get(i) ?? { call_id: "", name: "", arguments: "" };
        if (tc.id) cur.call_id = tc.id;
        if (tc.function?.name) cur.name += tc.function.name;
        if (tc.function?.arguments) cur.arguments += tc.function.arguments;
        calls.set(i, cur);
      }
      if (choice?.finish_reason) finished = true;
    }
  }
  if (!finished && !calls.size) throw new ProviderError("The AI service stopped mid-answer.", 502, 15);
  let n = 0;
  for (const call of [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c)) {
    if (!call.name) continue;
    yield { type: "call", call: { ...call, call_id: call.call_id || `call_${Date.now()}_${n++}`, arguments: call.arguments || "{}" } };
  }
  yield { type: "done", id: `${p.id}-${Date.now()}` };
}

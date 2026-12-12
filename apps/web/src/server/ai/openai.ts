import "server-only";
import { env } from "@hobby/config/env";
import { getSetting } from "../settings";

/**
 * A small, dependency-free client for the OpenAI Responses API with streaming.
 * Any OpenAI-compatible gateway works through OPENAI_BASE_URL (or the admin's provider setting),
 * which is how other models (Claude, Gemini via a gateway) can power the assistant.
 */

export type InputItem =
  | { role: "user" | "assistant" | "system" | "developer"; content: string }
  /** raw: the provider's own copy of the turn that made this call (Claude's thinking and tool blocks), sent back unchanged. */
  | { type: "function_call"; call_id: string; name: string; arguments: string; raw?: unknown }
  | { type: "function_call_output"; call_id: string; output: string };

export type ToolDef =
  | {
      type: "function";
      name: string;
      description: string;
      parameters: Record<string, unknown>;
      strict?: boolean;
    }
  /** OpenAI's hosted web search: the model looks things up and cites real pages. */
  | { type: "web_search" };

export type FunctionCall = { call_id: string; name: string; arguments: string; raw?: unknown };

export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "call"; call: FunctionCall }
  | { type: "done"; id: string; usage?: { input_tokens?: number; output_tokens?: number } };

export class AIError extends Error {
  /** The provider's error code (invalid_api_key, model_not_found, http_401…), when it sent one. */
  code = "";
}

/** The model declined to answer (a safety refusal). Another provider is not asked: the coach says no kindly. */
export class CoachRefusal extends AIError {
  constructor() {
    super("The model declined this request.");
    this.code = "refusal";
  }
}

/** A provider error as a short, safe line for logs and the coach's notice: no key fragments. */
export function aiReason(err: unknown): string {
  const code = err instanceof AIError ? err.code : "";
  const msg = String((err as Error)?.message ?? err).replace(/\b(sk|gsk|AIza)[-_\w*.]{4,}/g, "[key]").slice(0, 140);
  return code ? `${code}: ${msg}` : msg;
}

/** Responses API stream errors come in a few shapes (top-level, nested error, failed response). */
function streamFailure(event: Record<string, unknown>): AIError {
  const r = event.response as { error?: { message?: string; code?: string; type?: string } | null; status?: string } | undefined;
  const nested = event.error as { message?: string; code?: string; type?: string } | undefined;
  const e = nested ?? r?.error ?? undefined;
  const err = new AIError(e?.message || String((event as { message?: string }).message || "") || `The AI could not answer (${String(event.type)}).`);
  err.code = String(e?.code || e?.type || (event as { code?: string }).code || "");
  return err;
}

export async function aiSettings() {
  const e = env();
  const [model, assistantEffort, plannerEffort, baseUrl] = await Promise.all([
    getSetting<string>("ai.model", e.MODEL),
    getSetting<string>("ai.assistantEffort", e.ASSISTANT_REASONING_EFFORT),
    getSetting<string>("ai.plannerEffort", e.PLAN_REASONING_EFFORT),
    getSetting<string>("ai.baseUrl", e.OPENAI_BASE_URL),
  ]);
  return {
    model,
    assistantEffort,
    plannerEffort,
    baseUrl: (baseUrl || "https://api.openai.com/v1").replace(/\/$/, ""),
    key: e.OPENAI_API_KEY,
  };
}

export async function* streamResponse(opts: {
  instructions: string;
  input: InputItem[] | string;
  tools?: ToolDef[];
  effort?: string;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  const s = await aiSettings();
  if (!s.key) throw new AIError("The AI is not configured (OPENAI_API_KEY is empty).");
  const body: Record<string, unknown> = {
    model: s.model,
    instructions: opts.instructions,
    // Another provider's private copy of a turn (raw) is not part of the Responses API.
    input: typeof opts.input === "string" ? opts.input : opts.input.map((i) => ("raw" in i ? { type: i.type, call_id: i.call_id, name: i.name, arguments: i.arguments } : i)),
    stream: true,
    store: false,
  };
  if (opts.tools?.length) body.tools = opts.tools;
  if (opts.effort) body.reasoning = { effort: opts.effort };
  if (opts.maxOutputTokens) body.max_output_tokens = opts.maxOutputTokens;

  const res = await fetch(`${s.baseUrl}/responses`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${s.key}` },
    body: JSON.stringify(body),
    // A provider that hangs must not freeze a chat or a plan forever.
    signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(180_000)]) : AbortSignal.timeout(180_000),
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    let message = `The AI service answered ${res.status}.`;
    let code = `http_${res.status}`;
    try {
      const j = (JSON.parse(text) as { error?: { message?: string; code?: string; type?: string } }).error;
      message = j?.message ?? message;
      code = j?.code || j?.type || code;
    } catch {
      /* not JSON */
    }
    const err = new AIError(res.status === 429 ? "The AI service is busy right now; try again in a moment." : message);
    err.code = code;
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const data = chunk
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      if (!data || data === "[DONE]") continue;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(data) as Record<string, unknown>;
      } catch {
        continue;
      }
      const type = event.type as string;
      if (type === "response.output_text.delta") {
        yield { type: "delta", text: String(event.delta ?? "") };
      } else if (type === "response.output_item.done") {
        const item = event.item as Record<string, unknown> | undefined;
        if (item?.type === "function_call") {
          yield {
            type: "call",
            call: {
              call_id: String(item.call_id),
              name: String(item.name),
              arguments: String(item.arguments ?? "{}"),
            },
          };
        }
      } else if (type === "response.completed") {
        const r = event.response as { id: string; usage?: { input_tokens?: number; output_tokens?: number } };
        yield { type: "done", id: r.id, usage: r.usage };
      } else if (type === "response.failed" || type === "error") {
        throw streamFailure(event);
      }
    }
  }
}

/** Convenience: the whole text of one non-tool answer. */
export async function completeText(opts: Parameters<typeof streamResponse>[0]): Promise<string> {
  let text = "";
  for await (const e of streamResponse(opts)) if (e.type === "delta") text += e.text;
  return text;
}

/** Speech to text (voice notes, dictation fallback when the browser has no speech recognition). */
export async function transcribe(audio: Blob, filename = "speech.webm", language?: string): Promise<string> {
  const s = await aiSettings();
  const e = env();
  // OpenAI when its key is set; otherwise Groq's free Whisper. Without either, the browser's own words are used.
  const via = s.key
    ? { base: s.baseUrl, key: s.key, model: e.TRANSCRIBE_MODEL }
    : e.GROQ_API_KEY
      ? { base: "https://api.groq.com/openai/v1", key: e.GROQ_API_KEY, model: e.GROQ_TRANSCRIBE_MODEL }
      : null;
  if (!via) throw new AIError("Voice transcription is not set up on this server.");
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", via.model);
  if (language) form.append("language", language);
  const res = await fetch(`${via.base}/audio/transcriptions`, {
    method: "POST",
    headers: { authorization: `Bearer ${via.key}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new AIError(`Transcription failed (${res.status}).`);
  const json = (await res.json()) as { text?: string };
  return json.text ?? "";
}

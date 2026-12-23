import "server-only";
import { db, event, newId } from "@hobby/db";

/**
 * Anonymous product events, to measure whether the goal is met: people finish onboarding, sessions get planned,
 * planned sessions get practised, and the coach is used. Never a user id, name, email or free text: only fixed
 * labels and small numbers. Fire and forget: analytics never slows down or breaks the app.
 */
export type EventName =
  | "start_preview"
  | "onboarding_completed"
  | "session_planned"
  | "account_deleted"
  | "session_completed"
  | "session_skipped"
  | "session_rescheduled"
  | "assistant_used"
  | "assistant_action";

export type EventProps = Record<string, string | number | boolean>;

export function track(name: EventName, props: EventProps = {}) {
  const clean: EventProps = {};
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "number" && Number.isFinite(v)) clean[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") clean[k] = v;
    // Labels only: short, lowercase identifiers (a tool name, "voice", "ai"), never what someone typed.
    else if (typeof v === "string" && /^[a-z0-9_:-]{1,32}$/.test(v)) clean[k] = v;
  }
  void db()
    .insert(event)
    .values({ id: newId("ev"), name, props: clean })
    .catch((err: unknown) => console.warn("[analytics]", err instanceof Error ? err.message : err));
}

import "server-only";
import { quickGoalCheck, type GoalCheck, type GoalReason, type GoalVerdict } from "@/lib/goal-check";
import { aiSettings, completeText } from "../ai/openai";

/**
 * Is this a hobby goal we can plan? Rules first (instant), then one short AI call that reads the words
 * the way a coach would: random letters, something that is not a hobby or a skill, something unsafe,
 * a goal for a different hobby, or a goal too vague to plan. The AI's verdict is cached, so the plan
 * request right after the wizard's check costs nothing. If the AI is off, slow or down, the rules decide.
 */

const CHECK_INSTRUCTIONS = `You screen goals for Hobby Lifestyle, an app that turns a hobby goal into weekly practice lessons.
A hobby is anything a person can get better at by practising in sessions: sports, fitness, music, art, crafts, games (chess, go, video games), languages, cooking, writing, coding, dance, photography, gardening, and so on. Be generous: odd or niche hobbies are fine.
Judge the hobby name and, when given, the goal.
verdict "invalid" when:
- reason "gibberish": random letters, keyboard mashing, or text with no meaning;
- reason "not_hobby": not something you practise or learn (e.g. "buy a car", "get rich", "hello", a question to the app);
- reason "unsafe": illegal, sexual, self-harm, or dangerous to others;
- reason "mismatch": the goal clearly belongs to another hobby than the one named (e.g. hobby Chess, goal "run a marathon").
verdict "vague" with reason "unclear" when it is a real hobby but the goal has no target at all (e.g. "chess", "get better", "learn"). Small or informal goals are NOT vague ("win against beginners" is fine).
Otherwise verdict "ok" with reason "ok". Typos and informal language are fine.
For "invalid" and "vague", write "message": one short, friendly sentence to the learner explaining what to change, and "suggestions": 2-3 concrete goals (max 9 words each) for the named hobby (or, for "mismatch"/"not_hobby", for what they probably meant). Write them in the language the learner used (Russian if they wrote Russian; use «вы»).
Answer with exactly one line of compact JSON and nothing else:
{"verdict":"ok|vague|invalid","reason":"ok|gibberish|not_hobby|unsafe|mismatch|unclear","message":"","suggestions":[]}`;

const VERDICTS = new Set<GoalVerdict>(["ok", "vague", "invalid"]);
const REASONS = new Set<GoalReason>(["ok", "gibberish", "too_short", "not_hobby", "unsafe", "mismatch", "unclear"]);
const TTL = 30 * 60_000;
const cache = new Map<string, { at: number; value: GoalCheck }>();

function keyOf(hobby: string, target: string | undefined) {
  return `${hobby.trim().toLowerCase()}\u0000${(target ?? "").trim().toLowerCase().replace(/\s+/g, " ")}`;
}

/** Reads the AI's one line leniently; anything unreadable counts as no answer. */
export function parseCheck(text: string): GoalCheck | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]) as Record<string, unknown>;
    const verdict = String(o.verdict ?? "") as GoalVerdict;
    if (!VERDICTS.has(verdict)) return null;
    let reason = String(o.reason ?? "") as GoalReason;
    if (!REASONS.has(reason)) reason = verdict === "ok" ? "ok" : verdict === "vague" ? "unclear" : "not_hobby";
    const suggestions = (Array.isArray(o.suggestions) ? o.suggestions : [])
      .filter((x): x is string => typeof x === "string" && x.trim().length > 2)
      .map((x) => x.trim().slice(0, 90))
      .slice(0, 3);
    return {
      verdict,
      reason: verdict === "ok" ? "ok" : reason,
      message: verdict === "ok" ? "" : String(o.message ?? "").trim().slice(0, 240),
      suggestions: verdict === "ok" ? [] : suggestions,
      by: "ai",
    };
  } catch {
    return null;
  }
}

export async function checkGoal(hobby: string, target?: string, opts: { lang?: string } = {}): Promise<GoalCheck> {
  const quick = quickGoalCheck(hobby, target);
  if (quick.verdict === "invalid") return quick;
  const key = keyOf(hobby, target);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const s = await aiSettings();
  if (!s.key) return quick;
  let value: GoalCheck | null = null;
  try {
    const text = await completeText({
      instructions: CHECK_INSTRUCTIONS,
      input: `Hobby: ${hobby.trim().slice(0, 60)}${target !== undefined ? `\nGoal: ${target.trim().slice(0, 240)}` : ""}${opts.lang === "ru" ? "\nApp language: Russian" : ""}`,
      effort: s.assistantEffort,
      maxOutputTokens: 600,
      signal: AbortSignal.timeout(12_000),
    });
    value = parseCheck(text);
  } catch (err) {
    console.warn("[goal-check] AI check unavailable:", err instanceof Error ? err.message : err);
  }
  // No usable answer: never block a real person because the AI is busy; the rules already passed.
  if (!value) return quick;
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
  return value;
}

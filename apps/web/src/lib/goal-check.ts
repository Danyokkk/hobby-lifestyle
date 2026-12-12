/**
 * The first line of defence before a plan is built: plain rules that catch keyboard mashing, spam and
 * empty input instantly, in the browser and on the server, with no AI. The AI check on the server
 * (server/planner/check.ts) then decides whether real words describe a hobby goal at all.
 */

export type GoalVerdict = "ok" | "vague" | "invalid";
export type GoalReason = "ok" | "gibberish" | "too_short" | "not_hobby" | "unsafe" | "mismatch" | "unclear";

export type GoalCheck = {
  verdict: GoalVerdict;
  reason: GoalReason;
  /** One sentence for the learner, already in their language (AI), or empty (the client shows a stock text). */
  message: string;
  /** Up to three clearer goals the learner can pick instead. */
  suggestions: string[];
  /** Where the verdict came from. */
  by: "rules" | "ai";
};

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю", "1234567890"];
const VOWELS = /[aeiouyаеёиоуыэюя]/giu;
const LETTERS = /\p{L}/gu;

/** A word that no language writes: a keyboard row, a stuck key, a repeated chunk, or a wall of consonants. */
export function mashedWord(raw: string): boolean {
  const w = raw.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (w.length < 4) return false;
  if (/(.)\1{3,}/u.test(w)) return true; // aaaa, кккк
  if (w.length >= 6 && /^(.{1,4})\1{2,}/u.test(w)) return true; // asdasdasd, hahaha is 2 chars x3: only from 6 letters
  // A run along one keyboard row: the whole short word (asdf, qwer) or five keys in a row inside a
  // longer one (asdfg…). Four keys inside a longer word are allowed: "property" contains "erty".
  // A keyboard run typed again and again (asdfasdf, qweqwe); "couscous" or "murmur" are not keyboard runs.
  const chunk = w.match(/^(.{3,5})\1+$/u)?.[1];
  for (const row of KEYBOARD_ROWS) {
    if (w.length <= 5 && row.includes(w)) return true;
    if (chunk && row.includes(chunk)) return true;
    for (let i = 0; i + 5 <= w.length; i++) if (row.includes(w.slice(i, i + 5))) return true;
  }
  const letters = w.match(LETTERS)?.length ?? 0;
  if (letters >= 5) {
    const latinOrCyr = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{N}]+$/u.test(w);
    if (latinOrCyr) {
      const vowels = w.match(VOWELS)?.length ?? 0;
      if (vowels === 0 && letters >= 5) return true; // sdfghj, zxcvb
      if (/[bcdfghjklmnpqrstvwxzбвгджзйклмнпрстфхцчшщ]{7,}/u.test(w)) return true; // 7 consonants in a row
    }
  }
  // One "word" of 25+ letters: no hobby goal needs it (the longest real ones are around 20).
  if (letters >= 25) return true;
  return false;
}

/**
 * Rules-only verdict for a hobby name and an optional goal. "invalid" stops the plan; anything else
 * goes on to the AI check (or straight to planning when the AI is off).
 */
export function quickGoalCheck(hobby: string, target?: string): GoalCheck {
  const bad = (reason: GoalReason): GoalCheck => ({ verdict: "invalid", reason, message: "", suggestions: [], by: "rules" });
  for (const [text, min] of [
    [hobby, 1],
    ...(target === undefined ? [] : ([[target, 3]] as const)),
  ] as const) {
    const s = text.trim();
    const letters = s.match(LETTERS)?.length ?? 0;
    if (letters < min) return bad(letters === 0 && s.length > 0 ? "gibberish" : "too_short");
    // Mostly symbols: "[][]{};;", "!!!!???" (short names such as "C++" or "D&D" are fine).
    const symbols = s.replace(/[\p{L}\p{N}\s]/gu, "").length;
    if (s.length >= 6 && symbols / s.length > 0.3) return bad("gibberish");
    const words = s.split(/[\s,.;:!?/()\-–—]+/).filter((x) => x.length >= 4);
    if (!words.length) continue;
    const mashed = words.filter(mashedWord).length;
    // One mashed word in a long sentence can be a typo; most of the words mashed is spam.
    if (mashed && mashed / words.length >= 0.5) return bad("gibberish");
  }
  return { verdict: "ok", reason: "ok", message: "", suggestions: [], by: "rules" };
}

/** The stock sentence for a verdict without an AI message (English keys for t()). */
export function reasonText(reason: GoalReason): string {
  switch (reason) {
    case "gibberish":
      return "That looks like random letters. Tell us what you want to learn in a few real words.";
    case "too_short":
      return "Add a few more words so your coach knows what to plan.";
    case "not_hobby":
      return "That does not sound like a hobby or a skill you can practise. Try something you would like to learn.";
    case "unsafe":
      return "Hobby Lifestyle cannot make a plan for that. Pick another goal.";
    case "mismatch":
      return "This goal sounds like a different hobby. Go back and pick the hobby it belongs to.";
    case "unclear":
      return "Your goal is a bit vague. A clear target makes a much better plan.";
    default:
      return "";
  }
}

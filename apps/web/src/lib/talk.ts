/**
 * Voice conversation helpers (no browser APIs, so they are unit-tested): telling the person's voice from the
 * coach's own voice coming back through the microphone, and noticing a goodbye.
 */

/** The words of a phrase, for comparing: lowercase, no accents (Greek too), letters and digits only. */
export function talkWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ς/g, "σ")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/**
 * Is what the microphone heard just the coach's own voice (an echo from the speakers)?
 * True when most of the heard words are words of the reply being read aloud.
 */
export function isEcho(heard: string, spoken: string): boolean {
  const h = talkWords(heard);
  if (!h.length) return true;
  const said = new Set(talkWords(spoken));
  const hits = h.filter((w) => said.has(w)).length;
  return hits / h.length >= 0.6;
}

/** Word forms count as the same word: "minute" and "minutes", «занятие» and «занятия». */
const stem = (w: string) => (w.length > 5 ? w.slice(0, 5) : w);
/** Short words that say nothing about who is talking; they are left out of the comparison. */
const MINOR = new Set(
  "the and you your for with that this what are was can will just its it's have has not but all how now then them they our out let get got one two ten это как что так там вот для его она они мне уже και για που τον την του της στο στη μου σου".split(" "),
);
/** Words that mean "stop and listen" on their own, when the coach is not saying them itself. */
const CUES = new Set(["stop", "wait", "hold", "pause", "actually", "стоп", "подожди", "погоди", "постой", "хватит", "σταματα", "περιμενε"]);

/**
 * Words heard while the coach speaks: the person cutting in, or the coach's own voice from the speakers?
 * Volume can't tell them apart (system voices play outside the browser's echo cancellation), so only words
 * count: a cue such as "wait" or «стоп», or at least two real words that are not in the reply, making up at
 * least half of what was heard. A misheard echo ("cord changes" for "chord changes") stays below that bar.
 */
export function isInterruption(heard: string, spoken: string): boolean {
  const said = new Set(talkWords(spoken).map(stem));
  const words = talkWords(heard);
  if (words.some((w) => CUES.has(w) && !said.has(stem(w)))) return true;
  const content = words.filter((w) => w.length >= 3 && !MINOR.has(w));
  const fresh = content.filter((w) => !said.has(stem(w)));
  return fresh.length >= 2 && fresh.length * 2 >= content.length;
}

/** What they said after cutting in, without the coach's own last words that the microphone caught first. */
export function stripEcho(heard: string, spoken: string): string {
  const said = new Set(talkWords(spoken).map(stem));
  const tokens = heard.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < tokens.length - 1) {
    const w = talkWords(tokens[i]!);
    if (w.length && w.every((x) => said.has(stem(x)) && !CUES.has(x))) i++;
    else break;
  }
  return tokens.slice(i).join(" ");
}

const BYE_EN =
  /\b(bye|bye-bye|goodbye|good bye|see you|see ya|talk (to you )?later|that'?s all|that is all|i'?m done|we'?re done|good ?night|gotta go|got to go|catch you later|end (the )?(call|chat|conversation|talk)|stop talking)\b/;
// «пока» also means "for now" («я пока не знаю»), so it counts only as the last word.
const BYE_RU = /(до свидания|до встречи|до завтра|на сегодня вс[её]|вс[её],? спасибо|спокойной ночи|увидимся|закончим разговор|заканчиваем)|(^|[\s,.!])пока[\s,.!]*$/;
// «γεια» is hello as well as goodbye, so it is left out. Accents are removed before matching.
const BYE_EL = /(αντιο|τα λεμε|καληνυχτα|αυτα για σημερα|ως εδω για σημερα|τελος η κουβεντα|κλεισε τη συζητηση)/;

/**
 * Is this short phrase a goodbye that ends the voice conversation? English, Russian or Greek.
 * Long sentences never count: "how do I say goodbye to a bad habit" is a question, not a goodbye.
 */
export function isGoodbye(text: string): boolean {
  const words = talkWords(text);
  if (!words.length || words.length > 7) return false;
  const plain = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ς/g, "σ")
    .replace(/\s+/g, " ")
    .trim();
  return BYE_EN.test(plain) || BYE_RU.test(text.toLowerCase().trim()) || BYE_EL.test(plain);
}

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

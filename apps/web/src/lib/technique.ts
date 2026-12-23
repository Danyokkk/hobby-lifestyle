import { familyOf, liveCues, type Family } from "./cues";
import type { Phase } from "./lesson";

/**
 * The lesson coach without a model: real help for the step in front of you (a technique check, common
 * topics like chords or breathing, what comes next), with something to see on screen. Used when the AI
 * is busy or not set up, so a lesson never gets a generic "I can't help" line.
 */
type Pair = [en: string, ru: string];
export type VisualArgs =
  | { kind: "checklist"; title: string; items: string[] }
  | { kind: "metronome"; title: string; bpm: number; beats_per_bar: number }
  | { kind: "breathing"; title: string; inhale: number; hold: number; exhale: number; rounds: number };
export type LessonAnswer = { text: string; visual?: VisualArgs };

const CHECKS: Record<Family, Pair[]> = {
  music: [
    ["Shoulders and wrists loose", "Плечи и запястья свободны"],
    ["Fingertips, not the pads", "Кончики пальцев, не подушечки"],
    ["A steady pulse: count or use a metronome", "Ровный пульс: считайте или включите метроном"],
    ["Clean notes before speed", "Сначала чисто, потом быстро"],
  ],
  movement: [
    ["Tall posture, shoulders relaxed", "Ровная осанка, плечи расслаблены"],
    ["Steady breathing: you could still talk", "Ровное дыхание: вы можете говорить"],
    ["Soft knees, soft landings", "Мягкие колени, мягкое приземление"],
    ["Stop if anything hurts", "Остановитесь, если что-то болит"],
  ],
  visual: [
    ["Light lines first, dark lines last", "Сначала лёгкие линии, тёмные в конце"],
    ["Squint to check the big shapes", "Прищурьтесь и проверьте крупные формы"],
    ["Long lines from the shoulder, not the wrist", "Длинные линии от плеча, не от кисти"],
    ["Step back every few minutes", "Каждые несколько минут отходите назад"],
  ],
  language: [
    ["Say it out loud, not just in your head", "Говорите вслух, не только про себя"],
    ["Copy the melody, not only the words", "Повторяйте мелодию фразы, а не только слова"],
    ["Use it in a sentence of your own", "Составьте с этим своё предложение"],
    ["Mistakes are fine: keep going", "Ошибки нормальны: продолжайте"],
  ],
  cooking: [
    ["Everything prepped before the heat", "Всё нарезано до того, как включить огонь"],
    ["Claw grip; the knife tip stays on the board", "Пальцы «когтем», кончик ножа на доске"],
    ["Taste and adjust as you go", "Пробуйте и поправляйте по ходу"],
    ["Medium heat unless the recipe says otherwise", "Средний огонь, если в рецепте не сказано иначе"],
  ],
  generic: [
    ["One thing at a time", "Одно за раз"],
    ["Slow and correct first", "Сначала медленно и правильно"],
    ["Notice what is getting easier", "Замечайте, что становится легче"],
    ["Tense? Reset and start again", "Зажались? Сбросьте и начните заново"],
  ],
};

type Topic = { test: RegExp; family?: Family[]; text: Pair; visual?: (L: (p: Pair) => string) => VisualArgs };
const TOPICS: Topic[] = [
  {
    test: /hurt|pain|sore|injur|болит|боль|травм/,
    text: ["Stop if it hurts. Shake it out, rest a minute, then go lighter. A sharp pain means stop for today.", "Если больно, остановитесь. Встряхните, отдохните минуту и продолжайте легче. Острая боль: на сегодня хватит."],
  },
  {
    test: /chord|аккорд|barre|барре/,
    text: ["Chords: fingertips just behind the fret, thumb behind the neck, wrist loose. Pick each string one by one to find the one that buzzes, then switch slowly between two chords for a minute.", "Аккорды: кончики пальцев сразу за ладом, большой палец за грифом, запястье свободно. Переберите струны по одной, найдите ту, что дребезжит, затем минуту медленно переключайтесь между двумя аккордами."],
    visual: (L) => ({ kind: "checklist", title: L(["Chord check", "Проверка аккорда"]), items: [L(["Fingertips just behind the fret", "Кончики пальцев сразу за ладом"]), L(["Thumb behind the neck", "Большой палец за грифом"]), L(["Every string rings clearly", "Каждая струна звучит чисто"]), L(["Switch slowly between two chords", "Медленно меняйте два аккорда"])] }),
  },
  {
    test: /strum|бой\b|боем|перебор/,
    text: ["Strumming: move from the wrist, not the elbow, and keep the hand going down and up even when you skip strings. Start with four down-strokes a bar.", "Бой: движение от кисти, не от локтя, рука ходит вниз-вверх, даже когда пропускает струны. Начните с четырёх ударов вниз на такт."],
    visual: (L) => ({ kind: "metronome", title: L(["Strum along", "Играйте под метроном"]), bpm: 70, beats_per_bar: 4 }),
  },
  {
    test: /rhythm|tempo|timing|metronome|\bbeat|ритм|темп(?!е бега)|метроном|счёт|счет/,
    text: ["Rhythm: set the metronome slow enough that it feels easy, play three clean rounds, then add 5 bpm.", "Ритм: поставьте метроном так медленно, чтобы было легко, сыграйте три чистых круга, затем прибавьте 5 ударов."],
    visual: (L) => ({ kind: "metronome", title: L(["Metronome", "Метроном"]), bpm: 70, beats_per_bar: 4 }),
  },
  {
    test: /faster|speed|quick|быстрее|скорост/,
    text: ["Speed comes from slow, clean repeats: drop the tempo until it is perfect, then add a little at a time.", "Скорость приходит из медленных чистых повторов: снизьте темп до идеального и прибавляйте понемногу."],
    visual: (L) => ({ kind: "metronome", title: L(["Slow it down", "Медленнее"]), bpm: 60, beats_per_bar: 4 }),
  },
  {
    test: /scale|гамм|finger|пальц/,
    family: ["music"],
    text: ["Scales: one finger per fret or key, slow and even, every note the same volume. Say the note names out loud for one round.", "Гаммы: один палец на лад или клавишу, медленно и ровно, все ноты одной громкости. Один круг называйте ноты вслух."],
  },
  {
    test: /breath|дыха|дыш/,
    text: ["Breathe in for 4, out for 6, and let your shoulders drop on the way out. Follow the circle on screen.", "Вдох на 4, выдох на 6, на выдохе опускайте плечи. Следуйте за кругом на экране."],
    visual: (L) => ({ kind: "breathing", title: L(["Breathe with me", "Дышим вместе"]), inhale: 4, hold: 0, exhale: 6, rounds: 5 }),
  },
  {
    test: /posture|осанк|sit|сид|hand position|положени|grip|хват|hold/,
    text: ["Posture: sit or stand tall, shoulders down and back, nothing clenched. If your hand or jaw is tight, shake it out and start again.", "Осанка: сидите или стойте ровно, плечи вниз и назад, ничего не зажато. Если кисть или челюсть зажаты, встряхните и начните снова."],
  },
  {
    test: /pace|cadence|stride|каденс|темп бега|шаг/,
    family: ["movement"],
    text: ["Easy pace: you can speak in full sentences. Short, quick steps, landing under your hips, arms swinging forward and back.", "Лёгкий темп: можно говорить целыми фразами. Короткие частые шаги, приземление под таз, руки двигаются вперёд-назад."],
  },
  {
    test: /stretch|растяж/,
    text: ["Hold each stretch 20 to 30 seconds, breathe out into it, and never bounce.", "Держите каждую растяжку 20-30 секунд, выдыхайте в неё и не пружиньте."],
  },
  {
    test: /proportion|shad|perspective|line|пропорц|тен|штрих|перспектив|лини/,
    family: ["visual"],
    text: ["Squint to see the big shapes, block them in with light lines, measure with your pencil at arm's length, then shade from light to dark.", "Прищурьтесь, чтобы увидеть крупные формы, наметьте их лёгкими линиями, измеряйте карандашом на вытянутой руке, затем тоните от светлого к тёмному."],
  },
  {
    test: /pronunc|accent|vocab|word|grammar|произнош|акцент|слов|граммат/,
    family: ["language"],
    text: ["Listen, then shadow: repeat right after the audio, copying its melody. Then use each new word in a sentence about your own day.", "Слушайте и повторяйте сразу за аудио, копируя мелодию. Затем используйте каждое новое слово в предложении о своём дне."],
  },
  {
    test: /knife|cut|chop|dice|нож|нареза|режь|heat|огонь|жар|salt|season|соль|солить|припра/,
    family: ["cooking"],
    text: ["Knife: claw grip, rock the blade with the tip on the board. Heat: medium until it sizzles. Season a little, taste, then adjust.", "Нож: пальцы «когтем», лезвие перекатывается, кончик на доске. Огонь: средний, пока не зашкворчит. Солите понемногу, пробуйте, поправляйте."],
  },
  {
    test: /memori|remember|forget|forgot|запомн|забыва|забыл/,
    text: ["Small chunks: learn two bars or lines, repeat them from memory, then add the next two. Recall beats rereading.", "Маленькими частями: выучите два такта или строки, повторите по памяти, затем добавьте следующие. Вспоминать полезнее, чем перечитывать."],
  },
  {
    test: /bored|tired|motivat|give up|lazy|устал|скучно|мотивац|лень|брос/,
    text: ["Make it smaller: one more clean minute, then decide. Showing up is the win today.", "Сделайте задачу меньше: ещё одна чистая минута, а потом решите. Сегодня победа уже в том, что вы здесь."],
  },
];

const TECHNIQUE = /techni|form\b|check|right|correct|wrong|how am i|doing ok|feedback|техник|правильн|проверь|ошиб|как у меня/;
const NEXT = /next step|what('?s| is) next|after this|что дальше|следующ/;
const WARM = /warm|размин|разогр/;
const REFLECT = /reflect|summar|how did (it|i) go|итог|подвед/;
const EXPLAIN = /how (do|should|can) i|what (do|should) i|explain|this step|what is this|как (мне|делать|правильно)|что делать|объясни|этот шаг/;

export function lessonAnswer(o: { message: string; hobby: string; lang: string; phase: Phase; step: { title: string; tip?: string; minutes: number }; next?: { title: string; tip?: string } }): LessonAnswer | null {
  const m = o.message.toLowerCase();
  const L = (p: Pair) => (o.lang === "ru" ? p[1] : p[0]);
  const fam = familyOf(o.hobby);
  const cue = liveCues(o.hobby, o.phase, o.lang)[0]!;
  const tip = o.step.tip?.trim();

  const topic = TOPICS.find((t) => t.test.test(m) && (!t.family || t.family.includes(fam)));
  if (topic) return { text: L(topic.text), visual: topic.visual?.(L) };

  if (TECHNIQUE.test(m)) {
    const items = CHECKS[fam].map(L);
    return {
      text: L([`Quick check for "${o.step.title}": go through these one at a time.${tip ? ` The cue for this step: ${tip}` : ""}`, `Быстрая проверка для «${o.step.title}»: пройдите по пунктам по одному.${tip ? ` Подсказка шага: ${tip}` : ""}`]),
      visual: { kind: "checklist", title: L(["Technique check", "Проверка техники"]), items },
    };
  }
  if (NEXT.test(m))
    return {
      text: o.next
        ? L([`Next: "${o.next.title}".${o.next.tip ? ` ${o.next.tip}` : ""} Finish this step cleanly first.`, `Дальше: «${o.next.title}».${o.next.tip ? ` ${o.next.tip}` : ""} Сначала чисто закончите этот шаг.`])
        : L(["This is the last step. Finish it, then press Finish session and write one line in Notes.", "Это последний шаг. Закончите его, нажмите «Завершить занятие» и запишите строчку в заметках."]),
    };
  if (WARM.test(m)) return { text: liveCues(o.hobby, "warmup", o.lang).slice(0, 2).join(" ") };
  if (REFLECT.test(m))
    return {
      text: L(["One thing that went well, one thing to fix next time: say it or type it in Notes, and I will bring it up in your next session.", "Одно, что получилось, и одно, что исправить: скажите или напишите в заметках, и я напомню об этом на следующем занятии."]),
    };
  if (EXPLAIN.test(m))
    return { text: L([`"${o.step.title}" (${o.step.minutes} min): ${tip || cue}`, `«${o.step.title}» (${o.step.minutes} мин): ${tip || cue}`]) };
  return null;
}

/** When nothing more specific fits: stay with the step, and say what the coach can do here. */
export function lessonFallback(o: { hobby: string; lang: string; phase: Phase; step: { title: string; tip?: string } }): string {
  const cue = liveCues(o.hobby, o.phase, o.lang)[0]!;
  const tip = o.step.tip?.trim() || cue;
  return o.lang === "ru"
    ? `Оставайтесь с шагом «${o.step.title}»: ${tip} Могу проверить технику, включить метроном или дыхание, или подсказать, что дальше.`
    : `Stay with "${o.step.title}": ${tip} I can check your technique, put a metronome or a breathing guide on screen, or tell you what comes next.`;
}

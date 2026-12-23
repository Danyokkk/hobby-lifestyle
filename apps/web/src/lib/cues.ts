import type { Phase } from "./lesson";

/**
 * Live cues for the lesson screen: short, practical lines from the coach that change while the person
 * practises. Free and instant (no AI call); tapping one asks the real coach about the step.
 */
type Pair = [en: string, ru: string];
type Bank = Partial<Record<Phase, Pair[]>>;

const FAMILIES: { test: RegExp; bank: Bank }[] = [
  {
    test: /guitar|piano|keys|drum|ukulele|violin|cello|bass|sing|vocal|music|гитар|пианин|фортепиан|барабан|укулеле|скрипк|виолончел|пени|вокал|музык/i,
    bank: {
      warmup: [
        ["Shake out your hands and shoulders, then start slowly.", "Встряхните кисти и плечи, начните медленно."],
        ["Play it slower than you think: clean first, fast later.", "Играйте медленнее, чем кажется: сначала чисто, потом быстро."],
        ["Breathe out and keep your grip light.", "Выдохните и держите хватку лёгкой."],
      ],
      practice: [
        ["Loop the hardest two bars, not the whole piece.", "Повторяйте два самых трудных такта, а не всё целиком."],
        ["Count out loud for one round: does the rhythm hold?", "Один круг посчитайте вслух: ритм держится?"],
        ["Three clean repeats in a row, then a little faster.", "Три чистых повтора подряд, потом чуть быстрее."],
        ["Tense shoulders? Drop them and play it again.", "Плечи зажаты? Опустите их и сыграйте ещё раз."],
      ],
      check: [
        ["Play it through once without stopping, mistakes included.", "Сыграйте один раз целиком, не останавливаясь, даже с ошибками."],
        ["Record a short take and listen for the rough spot.", "Запишите короткий дубль и найдите место, где сбиваетесь."],
      ],
      reflect: [
        ["What felt easier than last time?", "Что далось легче, чем в прошлый раз?"],
        ["Pick one spot to start with next time.", "Выберите место, с которого начнёте в следующий раз."],
      ],
    },
  },
  {
    test: /run|jog|cycl|bike|swim|fitness|workout|gym|yoga|stretch|pilates|dance|climb|box|бег|велосип|плаван|фитнес|трениров|йог|растяж|пилатес|танц|скалолаз|бокс/i,
    bank: {
      warmup: [
        ["Easy pace: you should be able to talk.", "Лёгкий темп: вы должны свободно говорить."],
        ["Loosen ankles, hips and shoulders before you push.", "Разомните голеностопы, бёдра и плечи, прежде чем ускоряться."],
        ["Breathe in through your nose, out slowly.", "Вдох носом, медленный выдох."],
      ],
      practice: [
        ["Stand tall and relax your shoulders.", "Выпрямитесь и расслабьте плечи."],
        ["Find a steady rhythm you could keep for a while.", "Найдите ровный ритм, который сможете держать."],
        ["Form over speed: slow down if it gets sloppy.", "Техника важнее скорости: замедлитесь, если стало небрежно."],
        ["Sip some water if you need it.", "Сделайте глоток воды, если нужно."],
      ],
      check: [
        ["How hard is it, 1 to 10? Aim for about 7.", "Насколько тяжело по шкале от 1 до 10? Цель около 7."],
        ["Can you still say a short sentence? Then the pace is right.", "Можете сказать короткую фразу? Значит, темп верный."],
      ],
      reflect: [
        ["Slow down for a minute and let your heart rate drop.", "Минуту двигайтесь медленно, пусть пульс снизится."],
        ["Gently stretch whatever feels tight.", "Мягко растяните то, что напряжено."],
      ],
    },
  },
  {
    test: /draw|paint|sketch|art|illustrat|watercolou?r|photo|calligraph|рисов|живопис|скетч|иллюстр|акварел|фото|каллиграф/i,
    bank: {
      warmup: [
        ["Loose lines first: fill a corner with quick circles.", "Сначала свободные линии: заполните угол быстрыми кругами."],
        ["Draw from the shoulder, not just the wrist.", "Рисуйте от плеча, а не только кистью."],
        ["Squint at your subject to see the big shapes.", "Прищурьтесь, чтобы увидеть крупные формы."],
      ],
      practice: [
        ["Big shapes first, details last.", "Сначала крупные формы, детали в конце."],
        ["Look at the subject more than at the paper.", "Смотрите на объект чаще, чем на лист."],
        ["Compare sizes: is this part really that big?", "Сравните размеры: эта часть правда такая большая?"],
        ["Step back for a second and look from a distance.", "Отойдите на секунду и посмотрите издалека."],
      ],
      check: [
        ["Flip it or look in a mirror to spot what is off.", "Переверните работу или посмотрите в зеркало, чтобы заметить ошибки."],
        ["Find the darkest dark and the lightest light.", "Найдите самое тёмное и самое светлое место."],
      ],
      reflect: [
        ["What is one thing that worked in this piece?", "Что одно в этой работе получилось?"],
        ["Take a photo: it is your progress log.", "Сфотографируйте: это ваш дневник прогресса."],
      ],
    },
  },
  {
    test: /spanish|english|french|german|japanese|italian|chinese|korean|portuguese|language|испан|англ|француз|немец|япон|итальян|китай|корей|португал|язык/i,
    bank: {
      warmup: [
        ["Say yesterday's words out loud before you look.", "Произнесите вчерашние слова вслух, прежде чем подглядывать."],
        ["Read one short line aloud, slowly and clearly.", "Прочитайте вслух одну короткую фразу, медленно и чётко."],
      ],
      practice: [
        ["Speak it, do not just read it.", "Проговаривайте вслух, а не только читайте."],
        ["Make your own sentence with the new word.", "Составьте своё предложение с новым словом."],
        ["Cover the translation and try to recall it.", "Закройте перевод и попробуйте вспомнить."],
        ["Shadow it: repeat right after the audio.", "Повторяйте сразу за аудио, как эхо."],
      ],
      check: [
        ["Explain today's topic in three sentences, out loud.", "Объясните сегодняшнюю тему в трёх предложениях вслух."],
        ["Which word keeps slipping? Write it on a sticky note.", "Какое слово ускользает? Запишите его на стикер."],
      ],
      reflect: [["Note three words you will use tomorrow.", "Запишите три слова, которые используете завтра."]],
    },
  },
  {
    test: /cook|bak|chef|kitchen|кулинар|готов|выпеч|кухн/i,
    bank: {
      warmup: [
        ["Read the steps once, then set out everything you need.", "Прочитайте шаги и выложите всё необходимое."],
        ["Sharp knife, clear board, tidy space.", "Острый нож, чистая доска, порядок на столе."],
      ],
      practice: [
        ["Taste as you go and adjust the salt.", "Пробуйте по ходу и поправляйте соль."],
        ["Same-size pieces cook evenly.", "Одинаковые кусочки готовятся равномерно."],
        ["Let the pan heat before anything goes in.", "Дайте сковороде прогреться, прежде чем что-то класть."],
      ],
      check: [["Look, smell, taste: what would make it better?", "Посмотрите, понюхайте, попробуйте: что сделает вкуснее?"]],
      reflect: [["Note one change for next time.", "Запишите одно изменение на следующий раз."]],
    },
  },
];

const GENERIC: Record<Phase, Pair[]> = {
  warmup: [
    ["Start slow and easy: the goal is to get going.", "Начните медленно и спокойно: главное, втянуться."],
    ["Put your phone face down for the next few minutes.", "Положите телефон экраном вниз на ближайшие минуты."],
    ["Take one deep breath, then begin.", "Сделайте глубокий вдох и начинайте."],
  ],
  practice: [
    ["Focus on one thing at a time.", "Сосредоточьтесь на одном за раз."],
    ["Slow and correct beats fast and sloppy.", "Медленно и правильно лучше, чем быстро и небрежно."],
    ["Stuck? Make it smaller and try again.", "Застряли? Упростите задачу и попробуйте снова."],
    ["Notice what is getting easier.", "Замечайте, что становится легче."],
  ],
  check: [
    ["Try it once without help: what still trips you up?", "Попробуйте один раз без подсказок: что ещё сбивает?"],
    ["Be honest: what would you redo?", "Честно: что бы вы переделали?"],
  ],
  reflect: [
    ["One sentence: what went well today?", "Одно предложение: что сегодня получилось?"],
    ["Pick where you will start next time.", "Решите, с чего начнёте в следующий раз."],
  ],
};

/** The cues for this hobby and phase, in the person's language (at least two). */
export function liveCues(hobby: string, phase: Phase, lang: string): string[] {
  const own = FAMILIES.find((f) => f.test.test(hobby))?.bank[phase] ?? [];
  const pairs = own.length >= 2 ? own : [...own, ...GENERIC[phase]];
  return pairs.map(([en, ru]) => (lang === "ru" ? ru : en));
}

/** Near the end of a step. */
export function closingCue(lang: string): string {
  return lang === "ru" ? "30 секунд до конца шага: завершите чисто." : "30 seconds left in this step: finish it cleanly.";
}

/** What tapping a cue asks the coach, by phase. */
export function cueQuestion(phase: Phase, lang: string): string {
  const q: Record<Phase, Pair> = {
    warmup: ["How should I warm up for this step?", "Как размяться перед этим шагом?"],
    practice: ["Check my technique for this step", "Проверьте мою технику на этом шаге"],
    check: ["How do I check this step well?", "Как хорошо проверить этот шаг?"],
    reflect: ["Help me reflect on today's practice", "Помогите подвести итог занятия"],
  };
  return lang === "ru" ? q[phase][1] : q[phase][0];
}

const FAMILY_KEYS = ["music", "movement", "visual", "language", "cooking"] as const;
export type Family = (typeof FAMILY_KEYS)[number] | "generic";

/** Which kind of hobby this is, for technique help (music, movement, visual, language, cooking). */
export function familyOf(hobby: string): Family {
  const i = FAMILIES.findIndex((f) => f.test.test(hobby));
  return i >= 0 ? FAMILY_KEYS[i]! : "generic";
}

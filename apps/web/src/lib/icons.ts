/**
 * Icon keys for hobbies and habits, shared by the server (what to store) and the UI (what to draw).
 * The drawing lives in components/ui/hobby-icon.tsx; this file has no React so the server can use it.
 */

export const ICON_KEYS = ["guitar", "running", "drawing", "cooking", "piano", "photography", "yoga", "languages", "chess", "pottery", "singing", "drums", "music", "dance", "painting", "calligraphy", "writing", "reading", "swimming", "cycling", "climbing", "fitness", "coding", "gardening", "gaming", "sewing", "woodwork", "film", "fishing", "ball", "astronomy", "puzzles", "coffee", "travel", "journal", "water", "check", "sparkle"] as const;

export type IconKey = (typeof ICON_KEYS)[number];

export const isIconKey = (v: unknown): v is IconKey => typeof v === "string" && (ICON_KEYS as readonly string[]).includes(v);

/** Icons a person can pick for a habit, in picker order. */
export const HABIT_ICONS: IconKey[] = ["check", "guitar", "running", "drawing", "reading", "yoga", "cooking", "piano", "water", "gardening", "photography", "chess"];

/** Emoji saved before the icon system: still in older goals and habits. */
const LEGACY: Record<string, IconKey> = {
  "🎸": "guitar", "🏃": "running", "✏️": "drawing", "✏": "drawing", "🍳": "cooking", "🎹": "piano", "📷": "photography",
  "🧘": "yoga", "🗣️": "languages", "🗣": "languages", "♟️": "chess", "♟": "chess", "🏺": "pottery", "✅": "check", "📚": "reading",
  "💧": "water", "🌱": "gardening", "📝": "journal", "✨": "sparkle", "🎤": "singing", "🥁": "drums", "🎵": "music", "🎶": "music",
  "💃": "dance", "🎨": "painting", "🏊": "swimming", "🚴": "cycling", "🧗": "climbing", "🏋️": "fitness", "💻": "coding",
  "🎮": "gaming", "🧵": "sewing", "🪚": "woodwork", "🎬": "film", "🎣": "fishing", "⚽": "ball", "🏀": "ball", "🔭": "astronomy",
  "🧩": "puzzles", "☕": "coffee", "✈️": "travel",
};

/** Words in a hobby or habit name, English and Russian, and the icon they suggest. First match wins. */
const WORDS: [RegExp, IconKey][] = [
  [/guitar|ukulele|bass guitar|гитар|укулеле/i, "guitar"],
  [/piano|keyboard|пианин|фортепиан|синтез/i, "piano"],
  [/sing|vocal|choir|пени|вокал|хор/i, "singing"],
  [/drum|percussion|барабан|ударн/i, "drums"],
  [/violin|cello|flute|sax|trumpet|music|скрипк|флейт|саксоф|музык/i, "music"],
  [/danc|ballet|танц|балет/i, "dance"],
  [/\brun|jog|marathon|\b5 ?k\b|бег|пробеж|марафон/i, "running"],
  [/yoga|meditat|stretch|pilates|йог|медитац|растяж|пилатес/i, "yoga"],
  [/swim|surf|sail|kayak|плава|сёрф|серф|парус|байдар/i, "swimming"],
  [/cycl|bike|bicycl|вело/i, "cycling"],
  [/climb|hik|boulder|trek|скалолаз|поход|горы/i, "climbing"],
  [/\bgym|weightlift|fitness|workout|calisthen|boxing|тренажёрн|фитнес|трениров|бокс/i, "fitness"],
  [/football|soccer|basket|volley|tennis|ball|футбол|баскет|волейбол|теннис|мяч/i, "ball"],
  [/chess|шахмат/i, "chess"],
  [/puzzle|rubik|sudoku|головоломк|судоку/i, "puzzles"],
  [/cook|bak|chef|кулинар|готов|выпеч/i, "cooking"],
  [/coffee|barista|кофе|бариста/i, "coffee"],
  [/photo|фото/i, "photography"],
  [/film|video|cinema|кино|видео/i, "film"],
  [/paint|watercolor|живопис|акварел|краск/i, "painting"],
  [/calligraph|lettering|каллиграф/i, "calligraphy"],
  [/draw|sketch|illustrat|рисова|рисун|скетч|иллюстр/i, "drawing"],
  [/pottery|ceramic|clay|гончар|керамик|глин/i, "pottery"],
  [/knit|sew|crochet|embroid|вязан|шить|шитьё|вышив/i, "sewing"],
  [/wood|carpent|diy|столяр|дерев/i, "woodwork"],
  [/garden|plant|сад|огород|растен/i, "gardening"],
  [/code|coding|program|developer|код|програм/i, "coding"],
  [/\bgam(e|ing)|видеоигр|игр[ау]/i, "gaming"],
  [/language|english|spanish|french|german|japanese|chinese|язык|английск|испанск|француз|немецк|японск|китайск/i, "languages"],
  [/journal|diary|дневник/i, "journal"],
  [/writ|poetry|poem|писа|стих|поэз/i, "writing"],
  [/\bread|\bbook|чтени|читать|книг/i, "reading"],
  [/fish|рыбал/i, "fishing"],
  [/astronom|stargaz|telescope|астроном|звёзд|звезд/i, "astronomy"],
  [/travel|путешеств/i, "travel"],
  [/water|hydrat|вод[аыу]/i, "water"],
];

/**
 * The icon for a hobby or habit. `value` is what is stored (an icon key, or an emoji from before
 * the icon system); `name` is the hobby or habit title, used when the stored value says nothing.
 */
export function iconKey(value?: string | null, name?: string | null): IconKey {
  const v = value?.trim() ?? "";
  if (isIconKey(v)) return v;
  if (v && LEGACY[v]) return LEGACY[v];
  if (name) for (const [re, key] of WORDS) if (re.test(name)) return key;
  return "sparkle";
}


/** The icon to store for a habit: the picked key, an old emoji converted, or one guessed from the title. */
export function habitIcon(value?: string | null, title?: string | null): IconKey {
  const key = iconKey(value, title);
  return key === "sparkle" && !value ? "check" : key;
}

/** The icon to store for a goal: the built-in hobby's icon, else one guessed from the name. */
export function goalIcon(hobby: string, builtin?: string | null): IconKey {
  return builtin && isIconKey(builtin) && builtin !== "sparkle" ? builtin : iconKey(null, hobby);
}

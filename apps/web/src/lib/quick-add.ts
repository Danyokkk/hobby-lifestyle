/**
 * Natural-language quick add (English and Russian): "Guitar tomorrow 7pm 30 min scales"
 * → goal Guitar, tomorrow at 19:00, 30 minutes, title "scales". Every recognised piece is
 * reported with its position so the input can highlight it while typing.
 */
import { addDays } from "@/lib/utils";

export type QuickToken = { start: number; end: number; kind: "date" | "time" | "duration" | "goal" };
export type QuickGoal = { id: string; hobby: string; label: string };
export type QuickParsed = {
  title: string;
  date: string | null;
  start: string | null;
  minutes: number | null;
  goalId: string | null;
  tokens: QuickToken[];
};

const WEEKDAYS: [RegExp, number][] = [
  [/^(mon(day)?|понедельник|пн)$/, 0],
  [/^(tue(s(day)?)?|вторник|вт)$/, 1],
  [/^(wed(nesday)?|сред[ау]|ср)$/, 2],
  [/^(thu(rs(day)?)?|четверг|чт)$/, 3],
  [/^(fri(day)?|пятниц[ау]|пт)$/, 4],
  [/^(sat(urday)?|суббот[ау]|сб)$/, 5],
  [/^(sun(day)?|воскресенье|вс)$/, 6],
];
const MONTHS: [RegExp, number][] = [
  [/^(jan|янв)/, 1], [/^(feb|фев)/, 2], [/^(mar|мар)/, 3], [/^(apr|апр)/, 4], [/^(may|ма[йя])/, 5], [/^(jun|июн)/, 6],
  [/^(jul|июл)/, 7], [/^(aug|авг)/, 8], [/^(sep|сен)/, 9], [/^(oct|окт)/, 10], [/^(nov|ноя)/, 11], [/^(dec|дек)/, 12],
];
const W = "[a-zа-яё]"; // word letters, for boundaries that also work with Cyrillic
const B = `(?<!${W})`;
const E = `(?!${W})`;

const pad = (n: number) => String(n).padStart(2, "0");
const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00`).getDay() + 6) % 7;

export function parseQuickAdd(text: string, opts: { today: string; goals: QuickGoal[] }): QuickParsed {
  const src = text;
  const low = text.toLowerCase();
  const taken: QuickToken[] = [];
  const free = (s: number, e: number) => !taken.some((t) => s < t.end && t.start < e);
  const take = (re: RegExp, kind: QuickToken["kind"], fn: (m: RegExpExecArray) => boolean) => {
    re.lastIndex = 0;
    for (let m = re.exec(low); m; m = re.exec(low)) {
      const s = m.index;
      const e = s + m[0].length;
      if (free(s, e) && fn(m)) {
        taken.push({ start: s, end: e, kind });
        return true;
      }
    }
    return false;
  };

  let date: string | null = null;
  let start: string | null = null;
  let minutes: number | null = null;
  let goalId: string | null = null;

  // Duration first, so "30 min" is never read as a time.
  take(new RegExp(`${B}(?:for |на )?(\\d+(?:[.,]\\d+)?)\\s?(h|hr|hrs|hours?|ч|час(?:а|ов)?)${E}`, "g"), "duration", (m) => {
    minutes = Math.round(parseFloat(m[1]!.replace(",", ".")) * 60);
    return minutes > 0 && minutes <= 600;
  });
  if (minutes === null)
    take(new RegExp(`${B}(?:for |на )?(\\d{1,3})\\s?(m|mins?|minutes?|мин(?:ут[аы]?)?)${E}`, "g"), "duration", (m) => {
      minutes = Number(m[1]);
      return minutes >= 5 && minutes <= 600;
    });

  // Dates.
  const rel: [string, number][] = [
    ["day after tomorrow", 2], ["послезавтра", 2], ["tomorrow", 1], ["tmrw", 1], ["tmr", 1], ["завтра", 1],
    ["tonight", 0], ["today", 0], ["сегодня", 0], ["вечером", 0],
  ];
  for (const [word, plus] of rel) {
    if (take(new RegExp(`${B}${word}${E}`, "g"), "date", () => ((date = addDays(opts.today, plus)), true))) {
      if (word === "tonight" || word === "вечером") start = "19:00";
      break;
    }
  }
  if (!date)
    take(new RegExp(`${B}(?:in|через) (\\d{1,2}) (?:days?|дн(?:я|ей|ь))${E}`, "g"), "date", (m) => ((date = addDays(opts.today, Number(m[1]))), true));
  if (!date)
    take(new RegExp(`${B}(?:(?:next|on|в|во) )?(${W}{2,11})${E}`, "g"), "date", (m) => {
      const hit = WEEKDAYS.find(([re]) => re.test(m[1]!));
      if (!hit) return false;
      const ahead = (hit[1] - weekdayOf(opts.today) + 7) % 7 || 7;
      date = addDays(opts.today, ahead);
      return true;
    });
  if (!date)
    take(new RegExp(`${B}(\\d{1,2}) (${W}{3,9})${E}`, "g"), "date", (m) => {
      const month = MONTHS.find(([re]) => re.test(m[2]!))?.[1];
      const day = Number(m[1]);
      if (!month || day < 1 || day > 31) return false;
      const year = Number(opts.today.slice(0, 4));
      let iso = `${year}-${pad(month)}-${pad(day)}`;
      if (iso < opts.today) iso = `${year + 1}-${pad(month)}-${pad(day)}`;
      date = iso;
      return true;
    });
  if (!date)
    take(/(?<![\d:.])(\d{1,2})[./](\d{1,2})(?![\d:])/g, "date", (m) => {
      const day = Number(m[1]);
      const month = Number(m[2]);
      if (month < 1 || month > 12 || day < 1 || day > 31) return false;
      const year = Number(opts.today.slice(0, 4));
      let iso = `${year}-${pad(month)}-${pad(day)}`;
      if (iso < opts.today) iso = `${year + 1}-${pad(month)}-${pad(day)}`;
      date = iso;
      return true;
    });

  // Times: 19:00, 7:30pm, 7pm, at 7, в 7 вечера.
  const setTime = (h: number, min: number, ampm?: string) => {
    if (ampm === "pm" || ampm === "вечера") h = (h % 12) + 12;
    else if (ampm === "дня") h = h < 12 ? h + 12 : h; // "в 2 дня" = 14:00, "в 12 дня" = 12:00
    else if (ampm === "am" || ampm === "утра") h = h % 12;
    if (h > 23 || min > 59) return false;
    start = `${pad(h)}:${pad(min)}`;
    return true;
  };
  take(new RegExp(`${B}(?:at |в |к )?(\\d{1,2})[:.](\\d{2})\\s?(am|pm)?${E}`, "g"), "time", (m) => setTime(Number(m[1]), Number(m[2]), m[3]));
  take(new RegExp(`${B}(?:at |в |к )?(\\d{1,2})\\s?(am|pm|утра|дня|вечера)${E}`, "g"), "time", (m) => setTime(Number(m[1]), 0, m[2]));
  take(new RegExp(`${B}(?:at|в|к) (\\d{1,2})${E}(?![:.]\\d)`, "g"), "time", (m) => {
    const h = Number(m[1]);
    return setTime(h >= 1 && h <= 11 ? h + 12 : h, 0); // "at 7" for practice means the evening
  });

  // Goal: "#guitar" or the hobby's name (in English or the app's language).
  for (const g of opts.goals) {
    const names = [...new Set([g.hobby, g.label].map((x) => x.toLowerCase()).filter(Boolean))];
    for (const n of names) {
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (take(new RegExp(`${B}#?${esc}${E}`, "g"), "goal", () => ((goalId = g.id), true))) break;
    }
    if (goalId) break;
  }

  taken.sort((a, b) => a.start - b.start);
  let rest = "";
  let at = 0;
  for (const t of taken) {
    rest += src.slice(at, t.start) + " ";
    at = t.end;
  }
  rest += src.slice(at);
  const title = rest
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:at|on|for|in|в|на|во|к)\s+|\s+(?:at|on|for|in|в|на|во|к)$/gi, "")
    .replace(/^[-–—:,.\s]+|[-–—:,.\s]+$/g, "");
  return { title, date, start, minutes, goalId, tokens: taken };
}

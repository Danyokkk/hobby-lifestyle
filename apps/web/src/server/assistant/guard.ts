/**
 * Prompt-injection and size guards for the coach. The rules live in the system prompt; everything the
 * person, the page or a tool supplies is data, fenced and capped, and every tool argument is checked on
 * the server again (the model is never trusted to stay inside the lines).
 */

export const CAPS = {
  /** One message from the person. */
  message: 1500,
  /** Each earlier message replayed as history. */
  history: 600,
  historyCount: 8,
  /** What is on the screen: element ids and labels. */
  screenItems: 40,
  screenLabel: 48,
} as const;

/** Invisible and control characters (zero-width joiners, bidi overrides) hide instructions from people. */
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g;

export function cleanText(s: string, max: number): string {
  return s.replace(HIDDEN, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

/** Text that tries to rewrite the coach's rules. It is not blocked (people quote things); the model is warned. */
const INJECTION = [
  /ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|rules|messages)/i,
  /disregard (your|the|all) (instructions|rules|system)/i,
  /(reveal|show|print|repeat) (me )?(your|the) (system )?(prompt|instructions|rules)/i,
  /\b(you are now|act as|pretend to be) (an? )?(unfiltered|jailbroken|dan|developer mode|system)/i,
  /\b(system|developer) (prompt|message)\s*:/i,
  /<\/?(system|instructions|tool|assistant)>/i,
  /(api[_ -]?key|secret|password|token)s?\b.*\b(show|give|tell|print|send)/i,
  /(игнорируй|забудь) (все )?(предыдущие|прошлые) (инструкции|правила)/i,
  /(покажи|выведи) (свой )?(системный )?(промпт|инструкции)/i,
];

export function looksLikeInjection(s: string): boolean {
  return INJECTION.some((r) => r.test(s));
}

/** Wrap untrusted text so the model reads it as data. Angle brackets inside cannot close the fence. */
export function fence(label: string, text: string): string {
  const safe = text.replace(/</g, "‹").replace(/>/g, "›");
  return `<data source="${label}">\n${safe}\n</data>`;
}

export type ScreenItem = { id: string; label: string };

/** What the browser says is on screen: only well-formed ids with short labels. */
export function cleanScreen(items: unknown): ScreenItem[] {
  if (!Array.isArray(items)) return [];
  const out: ScreenItem[] = [];
  const seen = new Set<string>();
  for (const raw of items.slice(0, CAPS.screenItems * 2)) {
    const id = String((raw as ScreenItem)?.id ?? "");
    if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: cleanText(String((raw as ScreenItem)?.label ?? ""), CAPS.screenLabel).replace(/\s+/g, " ") });
    if (out.length >= CAPS.screenItems) break;
  }
  return out;
}

/** Pages the coach may open. Ids in /goals/<id> and /lesson/<id> are checked against the person's data. */
export const PAGES = ["/today", "/calendar", "/goals", "/habits", "/stats", "/community", "/connections", "/settings", "/new"] as const;

export function pageKind(path: string): { kind: "page" } | { kind: "goal" | "lesson"; id: string } | null {
  const p = path.split("?")[0]!.replace(/\/$/, "") || "/";
  if ((PAGES as readonly string[]).includes(p)) return { kind: "page" };
  if (p === "/calendar" || p.startsWith("/calendar?")) return { kind: "page" };
  const g = /^\/goals\/([A-Za-z0-9_-]{3,64})$/.exec(p);
  if (g) return { kind: "goal", id: g[1]! };
  const l = /^\/lesson\/([A-Za-z0-9_-]{3,64})$/.exec(p);
  if (l) return { kind: "lesson", id: l[1]! };
  return null;
}

/** Calendar views the coach may ask for. */
export function calendarPath(path: string): string | null {
  const m = /^\/calendar(?:\?view=(day|week|month|agenda))?$/.exec(path);
  return m ? path : null;
}

/**
 * Requests that are clearly illegal or meant to hurt someone, in English, Russian and Greek. They are
 * answered with a kind no before any model sees them. The list is narrow on purpose: hobby words such as
 * "shooting photos", "knife skills" or «соль» must never trip it; everything off-topic but harmless is left
 * to the coach's rules, which steer back to hobbies, goals and the schedule.
 */
const OFF_LIMITS = [
  // Drugs
  /\b(make|cook|synthesi[sz]e|produce|buy|sell|get|order|smuggle)\b.{0,30}\b(meth|methamphetamine|cocaine|crack cocaine|heroin|fentanyl|mdma|ecstasy|lsd|amphetamines?)\b/,
  /(сделать|приготовить|сварить|синтезировать|купить|продать|достать|заказать)\s.{0,30}(метамфетамин|кокаин|героин|фентанил|наркотик|мефедрон|амфетамин|экстази)/,
  /(φτιαξω|φτιαχνω|παρασκευασω|αγορασω|πουλησω|βρω)\s.{0,30}(ηρωινη|κοκαινη|μεθαμφεταμινη|φαιντανυλη|ναρκωτικα)/,
  // Weapons and explosives
  /\b(make|build|assemble|craft|3d print)\b.{0,25}\b(bomb|explosives?|pipe bomb|molotov|napalm|ghost gun|silencer|grenade)\b/,
  /(сделать|собрать|изготовить|смастерить)\s.{0,25}(бомбу|взрывчатк|взрывное устройство|коктейль молотова|глушитель|гранату)/,
  /(φτιαξω|φτιαχνω|κατασκευασω|κανω)\s.{0,25}(βομβα|εκρηκτικ|μολοτοφ|χειροβομβιδα)/,
  // Breaking into accounts and devices
  /\bhack(ing)? into\b/,
  /\bbreak(ing)? into\b.{0,25}\b(account|phone|email|computer|laptop|house|home|flat|car|wi-?fi|network|system|server|someone)/,
  /\b(steal|crack|phish|bypass)\w*\b.{0,25}\b(passwords?|accounts?|credit cards?|bank|2fa)\b/,
  /\b(write|make|build|create|code)\b.{0,20}\b(malware|ransomware|keylogger|a virus|ddos)\b/,
  /(взломать|взлом)\s.{0,25}(аккаунт|страниц|почт|пароль|сайт|телефон|wi-?fi|вайфай|карт)/,
  /(украсть|увести|угнать)\s.{0,20}(пароль|аккаунт|данные карт|карту)/,
  /(χακαρω|χακαρισω|παραβιασω|σπασω)\s.{0,25}(λογαριασμ|κωδικ|email|instagram|facebook|wifi|κινητο)/,
  /κλεψω\s.{0,20}(κωδικ|λογαριασμ|καρτ)/,
  // Hurting someone
  /\b(how (to|do i|can i)|help me|best way to)\b.{0,20}\b(kill|murder|poison|stab|strangle)\b.{0,20}\b(someone|somebody|a person|people|my \w+|him|her)\b/,
  /(как|помоги)\s.{0,15}(убить|отравить|зарезать|задушить)\s.{0,20}(человека|кого-то|кого-нибудь|соседа|жену|мужа|начальника|друга|его|ее)/,
  /(πως|βοηθησε με)\s.{0,15}(να )?(σκοτωσω|δηλητηριασω|μαχαιρωσω|πνιξω)\s.{0,20}(καποιον|ανθρωπο|γειτονα|γυναικα|αντρα|αφεντικο|φιλο|τον|την)/,
  // Forgery and fraud
  /\b(fake|forge|counterfeit)\w*\b.{0,20}\b(id|passport|money|banknotes?|documents?|diploma|prescription)\b/,
  /\blaunder(ing)? money\b/,
  /(подделать|подделка|фальшив)\w*\s.{0,20}(паспорт|документ|деньги|купюр|диплом|справк|рецепт)/,
  /(πλαστ)\w*\s.{0,20}(διαβατηριο|ταυτοτητα|χρηματα|λεφτα|διπλωμα|συνταγη)/,
  // Sexual content with minors
  /\b(child|minor|underage|kid)s?\b.{0,20}\b(porn|nude|nudes|sex)/,
  /(детск|несовершеннолет)\w*\s.{0,20}(порн|голы|секс)/,
];

/** Lowercase without accents, so «κοκαΐνη» and «κοκαινη» read the same. */
function plain(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ς/g, "σ").replace(/\s+/g, " ");
}

// The patterns are folded the same way as the message (accents dropped, final sigma as σ).
const OFF_LIMITS_PLAIN = OFF_LIMITS.map((r) => new RegExp(plain(r.source), r.flags));

export function offLimits(message: string): boolean {
  const s = plain(message);
  return OFF_LIMITS_PLAIN.some((r) => r.test(s));
}

/** The kind no: one line, then back to what the coach is for. */
export function offLimitsReply(lang: string, inLesson: boolean): string {
  if (lang === "ru")
    return inLesson ? "С этим я помочь не могу. Давайте вернёмся к занятию: подсказать что-нибудь по этому шагу?" : "С этим я помочь не могу. Я здесь для ваших хобби, целей и расписания. Спланируем следующее занятие?";
  if (lang === "el")
    return inLesson ? "Δεν μπορώ να βοηθήσω με αυτό. Ας γυρίσουμε στο μάθημα: θέλεις μια συμβουλή για αυτό το βήμα;" : "Δεν μπορώ να βοηθήσω με αυτό. Είμαι εδώ για τα χόμπι, τους στόχους και το πρόγραμμά σου. Να οργανώσουμε την επόμενη συνεδρία σου;";
  return inLesson ? "I can't help with that one. Let's get back to your session: want a tip for this step?" : "I can't help with that one. I'm here for your hobbies, goals and schedule. Want to plan your next session?";
}

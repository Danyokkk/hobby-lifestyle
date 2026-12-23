import "server-only";
import { and, desc, eq, gte, ne } from "drizzle-orm";
import { assistantMessage, db, goal, practice } from "@hobby/db";
import type { Phase } from "@/lib/lesson";
import { addDays, daysBetween } from "@/lib/utils";
import { userClock } from "./clock";
import { activeDays, streakFrom } from "./data";

/**
 * Live comments for the lesson screen that are about this person: what they wrote after their last
 * sessions, how those went, what they asked the coach, their streak and goal. Built from their own data
 * each time the lesson opens (no AI call, so it is instant and works when the AI is busy).
 */
export type InsightKind = "note" | "mood" | "chat" | "coach" | "progress" | "streak" | "focus" | "goal" | "back" | "time";
export type Insight = { id: string; kind: InsightKind; text: string; phase?: Phase };

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : t;
};
const firstSentence = (s: string) => clip(s.replace(/\*\*/g, "").split(/(?<=[.!?])\s/)[0] ?? s, 110);

/** What a note says, as a follow-up for today (pain, speed, buzzing, forgetting, tiredness, a good or hard day). */
const NOTE_SIGNALS: { test: RegExp; text: [string, string] }[] = [
  { test: /hurt|pain|sore|ache|болит|боль|ноет/i, text: ["You noted it hurt last time: warm up longer and stop if it comes back.", "В прошлый раз было больно: разминайтесь дольше и остановитесь, если вернётся."] },
  { test: /buzz|mute|dead note|жужж|дребезж|глух/i, text: ["Your note mentioned buzzing: press just behind the fret today.", "В заметке было дребезжание: сегодня прижимайте сразу за ладом."] },
  { test: /fast|rush|tempo|speed|быстр|спеш|темп/i, text: ["Last time speed got in the way: half tempo first today.", "В прошлый раз мешала скорость: сегодня сначала в половину темпа."] },
  { test: /forgot|forget|remember|забыл|забыва|запомн/i, text: ["You wrote that you forgot parts: recap last time's piece in the warm-up.", "Вы писали, что забыли часть: повторите прошлый материал в разминке."] },
  { test: /tired|exhaust|sleepy|устал|сонн|вымотал/i, text: ["You were tired last time: a shorter, cleaner session still counts.", "В прошлый раз была усталость: короче, но чище тоже засчитывается."] },
  { test: /hard|difficult|struggl|confus|сложн|трудн|тяжел|не получ|запута/i, text: ["Last time was hard: slow it down today and it will click.", "В прошлый раз было трудно: сегодня медленнее, и всё получится."] },
  { test: /great|easy|fun|good|love|nice|понрав|легко|отлично|хорошо|круто|супер/i, text: ["Last time went well: make one thing a little harder today.", "Прошлый раз прошёл хорошо: сегодня усложните одну вещь."] },
];

const QUICK_ACTION = /plan my week|move|skip|reschedul|open|timer|10 minutes|ten minutes|connect|calendar|habit|new goal|распланир|перенес|пропуст|открой|таймер|10 минут|подключ|календар|привычк|нов(ая|ую) цел/i;
const PREFAB = /^(check my technique for this step|show me a metronome|give me one quick tip|i'm losing focus, help|how should i warm up for this step\??|how do i check this step well\??|help me reflect on today's practice|tell me more about this|проверьте мою технику|покажите метроном|дайте один быстрый совет|теряю концентрацию|как размяться перед этим шагом|как хорошо проверить этот шаг|помогите подвести итог|подскажи подробнее)/i;
const CANNED = /^(i can still help|я всё равно помогу|stay with "|оставайтесь с шагом|\(|that did not work|не получилось)/i;

export async function lessonInsights(userId: string, sessionId: string, lang: string): Promise<Insight[]> {
  const L = (en: string, ru: string) => (lang === "ru" ? ru : en);
  const [cur] = await db()
    .select({ goalId: practice.goalId, hobby: goal.hobby, target: goal.target, deadline: goal.deadline })
    .from(practice)
    .innerJoin(goal, eq(goal.id, practice.goalId))
    .where(and(eq(practice.id, sessionId), eq(practice.userId, userId)));
  if (!cur) return [];
  const clock = await userClock(userId);
  const today = clock.date;
  const since = new Date(Date.now() - 21 * 86_400_000);

  const [past, chats, days] = await Promise.all([
    db()
      .select({ id: practice.id, date: practice.date, status: practice.status, note: practice.note, mood: practice.mood, focus: practice.focusSeconds, minutes: practice.minutes, title: practice.title })
      .from(practice)
      .where(and(eq(practice.userId, userId), eq(practice.goalId, cur.goalId), ne(practice.id, sessionId)))
      .orderBy(desc(practice.date), desc(practice.start)),
    db()
      .select({ role: assistantMessage.role, content: assistantMessage.content, page: assistantMessage.page })
      .from(assistantMessage)
      .where(and(eq(assistantMessage.userId, userId), gte(assistantMessage.createdAt, since)))
      .orderBy(desc(assistantMessage.createdAt))
      .limit(60),
    activeDays(userId, today),
  ]);

  const out: Insight[] = [];
  const add = (kind: InsightKind, text: string, phase?: Phase) => out.push({ id: `${kind}-${out.length}`, kind, text, phase });
  const done = past.filter((p) => p.status === "done" && p.date <= today);
  const total = past.length + 1;
  const last = done[0];

  // Their own words from last time, and what they point to today.
  const noted = done.find((p) => p.note.trim().length >= 3 && daysBetween(p.date, today) <= 60);
  if (noted) {
    add("note", L(`Your note from last time: “${clip(noted.note, 90)}”`, `Ваша заметка с прошлого раза: «${clip(noted.note, 90)}»`), "warmup");
    const signal = NOTE_SIGNALS.find((s) => s.test.test(noted.note));
    if (signal) add("note", L(...signal.text));
    add("note", L(`Compared with last time (“${clip(noted.note, 40)}”), what changed?`, `По сравнению с прошлым разом («${clip(noted.note, 40)}»), что изменилось?`), "reflect");
  }
  // What they asked the coach, and what it told them in a lesson.
  const asked = chats.filter((c) => c.role === "user" && c.content.length >= 8 && c.content.length <= 220 && !PREFAB.test(c.content.trim()) && !QUICK_ACTION.test(c.content));
  for (const q of asked.slice(0, 2)) add("chat", L(`You asked the coach: “${clip(q.content, 80)}”. Try it in this step.`, `Вы спрашивали тренера: «${clip(q.content, 80)}». Попробуйте на этом шаге.`));
  const tip = chats.find((c) => c.role === "assistant" && c.page.startsWith("/lesson") && c.content.length > 20 && !CANNED.test(c.content.trim()));
  if (tip) add("coach", L(`Coach's tip from last time: ${firstSentence(tip.content)}`, `Совет тренера с прошлого раза: ${firstSentence(tip.content)}`));

  if (last?.mood && last.mood <= 2) add("mood", L("Your last session felt tough. Slower is completely fine today.", "Прошлое занятие далось тяжело. Сегодня можно медленнее."), "warmup");
  else if (last?.mood && last.mood >= 4) add("mood", L("You enjoyed the last session: bring that feeling back.", "Прошлое занятие понравилось: верните это ощущение."), "warmup");
  if (last && last.focus > 0) {
    const a = Math.round(last.focus / 60);
    if (last.focus < last.minutes * 60 * 0.7) add("focus", L(`Last time you focused ${a} of ${last.minutes} minutes. Aim for the full time today.`, `В прошлый раз вы занимались ${a} из ${last.minutes} минут. Сегодня попробуйте всё время.`), "practice");
    else add("focus", L("You gave the last session your full time. Same again today.", "Прошлому занятию вы отдали всё время. Сегодня так же."), "practice");
  }
  if (last && daysBetween(last.date, today) > 6) add("back", L(`First ${cur.hobby.toLowerCase()} session in ${daysBetween(last.date, today)} days: an easy start counts.`, `Первое занятие за ${daysBetween(last.date, today)} дн.: лёгкое начало засчитывается.`), "warmup");
  const slipped = past.filter((p) => p.status === "skipped" && p.date >= addDays(today, -14)).length;
  if (slipped >= 2) add("back", L("A couple of sessions slipped lately. Today puts you back on track.", "Пара занятий недавно сорвалась. Сегодня вы снова в ритме."));

  // Progress, streak and the goal.
  const n = done.length + 1;
  add("progress", L(`Session ${n} of ${total} for "${clip(cur.target, 50)}".`, `Занятие ${n} из ${total} для цели «${clip(cur.target, 50)}».`));
  const streak = streakFrom(days, today);
  if (streak.current >= 2) add("streak", streak.today ? L(`Day ${streak.current} in a row. Nice rhythm.`, `${streak.current}-й день подряд. Отличный ритм.`) : L(`Finish this and your streak grows to ${streak.current + 1} days.`, `Завершите занятие, и серия вырастет до ${streak.current + 1} дн.`));
  const weeksLeft = Math.ceil(daysBetween(today, cur.deadline) / 7);
  if (weeksLeft > 0 && weeksLeft <= 52) add("goal", L(`${weeksLeft} ${weeksLeft === 1 ? "week" : "weeks"} to your goal. Every clean minute counts.`, `До цели ${weeksLeft} нед. Каждая чистая минута на счету.`), "reflect");
  const hour = Math.floor(clock.minutes / 60);
  if (hour < 9) add("time", L("Early start: give the warm-up an extra minute.", "Ранний старт: добавьте к разминке минуту."), "warmup");
  else if (hour >= 21) add("time", L("Late session: keep it light and focused.", "Позднее занятие: легко и сосредоточенно."), "warmup");
  return out;
}

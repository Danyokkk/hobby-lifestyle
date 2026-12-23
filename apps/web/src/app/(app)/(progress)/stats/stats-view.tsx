"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Play } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { stats } from "@/server/data";
import { Hot } from "@/components/app/page";
import { FlameIcon } from "@/components/ui/animated-icon";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/i18n";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import { useToday } from "@/lib/today-client";
import { addDays, minutesLabel, parseIso, weekStart } from "@/lib/utils";

type S = Awaited<ReturnType<typeof stats>>;
const WEEKS = 20;

/** The answer first ("You have practised 4 h 35 min"), then the days, the weeks and the hobbies behind it. */
export function StatsView({ s, hasHobby }: { s: S; hasHobby: boolean }) {
  const t = useT();
  const lang = useLang();
  if (!s.sessionsDone && !s.days.length)
    return (
      <section className="mx-auto max-w-2xl py-10 text-center sm:py-16">
        <h1 className="title text-balance">
          {t("Your progress starts with")} <Hot>{t("one session.")}</Hot>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-[17px] leading-relaxed text-muted">{t("After it you will see the time you practised, the days you showed up and how your weeks add up.")}</p>
        <Button asChild variant="accent" size="xl" className="mt-8">
          <Link href={hasHobby ? "/lesson/next?quick=10" : "/new"}>
            {hasHobby ? (
              <>
                <Play className="fill-current" /> {t("Start with 10 minutes")}
              </>
            ) : (
              t("Build my plan")
            )}
          </Link>
        </Button>
      </section>
    );
  const thisWeek = s.weeks.at(-1)?.minutes ?? 0;
  return (
    <div>
      <h1 className="title text-balance">
        {t("You have practised")} <Hot>{minutesLabel(s.totalMinutes, lang)}.</Hot>
      </h1>
      <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted">
        {t("{n} done, {p}% of what you planned.", { n: `${s.sessionsDone} ${plural(s.sessionsDone, lang, ["session", "sessions"], ["занятие", "занятия", "занятий"])}`, p: Math.round(s.completion * 100) })}{" "}
        {thisWeek > 0 ? t("{time} of it this week.", { time: minutesLabel(thisWeek, lang) }) : ""}
      </p>
      <div className="mt-8 grid gap-4">
        <Days s={s} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Weeks weeks={s.weeks} />
          <ByHobby s={s} />
        </div>
      </div>
    </div>
  );
}

function Days({ s }: { s: S }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const today = useToday();
  const days = new Set(s.days);
  const first = addDays(weekStart(today), -7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  const shown = [...days].filter((d) => d >= first).length;
  const word = (n: number) => plural(n, lang, ["day in a row", "days in a row"], ["день подряд", "дня подряд", "дней подряд"]);
  return (
    <section className="panel grid gap-x-12 gap-y-7 p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-center" aria-labelledby="days-title">
      <div className="min-w-0">
        <h2 id="days-title" className="text-[20px] font-semibold tracking-[-0.03em]">
          {t("Days you showed up")}
        </h2>
        <div role="img" aria-label={t("You practised or ticked a habit on {n} of the last {total} days.", { n: shown, total: WEEKS * 7 })} className="mt-4 grid max-w-[620px] gap-[3px] sm:gap-1.5" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>
          {weeks.map((w, i) => {
            const month = parseIso(w[0]!);
            const label = i === 0 || month.getMonth() !== parseIso(weeks[i - 1]![0]!).getMonth();
            return (
              <div key={w[0]} className="grid grid-cols-[minmax(0,1fr)] gap-[3px] sm:gap-1.5">
                <span className="h-5 whitespace-nowrap text-[12px] text-muted">{label && i < WEEKS - 1 ? month.toLocaleDateString(locale, { month: "short" }).replace(".", "") : ""}</span>
                {w.map((d) => (
                  <span key={d} title={parseIso(d).toLocaleDateString(locale, { day: "numeric", month: "long" })} className="aspect-square rounded-[30%]" style={{ background: d > today ? "transparent" : days.has(d) ? "var(--accent)" : "var(--wash)", boxShadow: d === today ? "0 0 0 2px var(--surface), 0 0 0 3.5px var(--ink)" : undefined }} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-4 md:flex-col md:gap-1 md:pr-4 md:text-center">
        <FlameIcon lit={s.streak.today} size={52} />
        <div>
          <p className="tabular text-[34px] font-semibold leading-none tracking-[-0.04em]">
            {s.streak.current} <span className="text-[16px] font-medium tracking-normal text-body">{word(s.streak.current)}</span>
          </p>
          <p className="mt-1.5 text-[14px] text-muted">{t("Your best: {n}", { n: s.streak.best })}</p>
        </div>
      </div>
    </section>
  );
}

function Weeks({ weeks }: { weeks: S["weeks"] }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const data = weeks.map((w) => ({ label: parseIso(w.week).toLocaleDateString(locale, { day: "numeric", month: "short" }).replace(".", ""), minutes: w.minutes }));
  return (
    <section className="panel min-w-0 p-5 sm:p-7" aria-labelledby="weeks-title">
      <h2 id="weeks-title" className="text-[20px] font-semibold tracking-[-0.03em]">
        {t("Minutes per week")}
      </h2>
      <div className="mt-5 h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: -20, right: 0, top: 6, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} minTickGap={18} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 12 }} />
            <Tooltip cursor={{ fill: "var(--wash)" }} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 14, fontSize: 14 }} labelStyle={{ color: "var(--muted)" }} itemStyle={{ color: "var(--ink)" }} formatter={(v) => [minutesLabel(Number(v), lang), t("Practised")]} labelFormatter={(l) => t("Week from {day}", { day: String(l) })} />
            <Bar dataKey="minutes" fill="var(--accent)" radius={[5, 5, 0, 0]} maxBarSize={28} animationDuration={700} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function ByHobby({ s }: { s: S }) {
  const t = useT();
  const lang = useLang();
  const max = Math.max(1, ...s.byHobby.map((h) => h.minutes));
  return (
    <section className="panel flex flex-col p-5 sm:p-7" aria-labelledby="hobby-title">
      <h2 id="hobby-title" className="text-[20px] font-semibold tracking-[-0.03em]">
        {t("By hobby")}
      </h2>
      {s.byHobby.length ? (
        <ul className="mt-5 space-y-4">
          {s.byHobby.map((h) => (
            <li key={h.hobby}>
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0 truncate font-medium text-ink">{t(h.hobby)}</span>
                <span className="tabular shrink-0 text-muted">{minutesLabel(h.minutes, lang)}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-wash">
                <motion.div className="h-full rounded-full" style={{ background: h.color }} initial={{ width: 0 }} animate={{ width: `${(h.minutes / max) * 100}%` }} transition={{ duration: 0.8 }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-[15px] text-muted">{t("Finish a session to see it here.")}</p>
      )}
      <div className="mt-auto pt-7">
        <div className="flex items-baseline justify-between gap-3 text-[15px]">
          <span className="font-medium text-ink">{t("Level {n}", { n: s.level.level })}</span>
          <span className="tabular text-[14px] text-muted">{t("{n} XP to level {next}", { n: s.level.next - s.level.into, next: s.level.level + 1 })}</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-wash">
          <div className="h-full rounded-full bg-ink" style={{ width: `${s.level.progress * 100}%` }} />
        </div>
        <p className="mt-2 text-[13px] text-muted">{t("Sessions, small habits and skills you master earn XP.")}</p>
      </div>
    </section>
  );
}

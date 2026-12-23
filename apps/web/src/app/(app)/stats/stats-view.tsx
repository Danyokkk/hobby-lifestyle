"use client";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import * as React from "react";
import { motion } from "motion/react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { stats } from "@/server/data";
import { PageHeader } from "@/components/shell/shell";
import { Ring } from "@/components/ui/primitives";
import { FlameIcon } from "@/components/ui/animated-icon";
import { addDays, minutesLabel, parseIso } from "@/lib/utils";
import { useToday } from "@/lib/today-client";

type S = Awaited<ReturnType<typeof stats>>;

const never = () => () => {};

/**
 * Counts up when you come here from another tab. A page opened directly is on screen before its scripts run, so
 * it shows the real number from the start: a slow phone must never read "0 sessions, streak 0".
 */
function Counter({ to, suffix = "" }: { to: number; suffix?: string }) {
  const inApp = React.useSyncExternalStore(never, () => true, () => false);
  const [v, setV] = React.useState(inApp ? 0 : to);
  const shown = React.useRef(v);
  React.useEffect(() => {
    const from = shown.current;
    if (from === to) return;
    let raf = 0;
    const start = performance.now();
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 900;
    const tick = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - start) / ms));
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
      else shown.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return (
    <span className="tabular">
      {v}
      {suffix}
    </span>
  );
}

/** "35 min", then "4 h 35 min": never rounded up to an hour that was not practised. */
function Practised({ minutes }: { minutes: number }) {
  const ru = useLang() === "ru";
  const small = "text-[0.5em] font-semibold tracking-normal text-muted";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return (
    <span className="whitespace-nowrap">
      {h > 0 && (
        <>
          <Counter to={h} /> <span className={small}>{ru ? "ч" : "h"}</span>{" "}
        </>
      )}
      {(h === 0 || (m > 0 && h < 100)) && (
        <>
          <Counter to={m} /> <span className={small}>{ru ? "мин" : "min"}</span>
        </>
      )}
    </span>
  );
}

export function StatsView({ s }: { s: S }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const today = useToday();
  const days = new Set(s.days);
  const cells = Array.from({ length: 20 * 7 }, (_, k) => addDays(today, -(20 * 7 - 1 - k)));
  const chart = s.weeks.map((w) => ({ label: parseIso(w.week).toLocaleDateString(locale, { day: "numeric", month: "short" }), minutes: w.minutes }));
  const totalByHobby = s.byHobby.reduce((a, b) => a + b.minutes, 0) || 1;

  return (
    <div>
      <PageHeader eyebrow={t("Stats")} title={t("Your progress")} subtitle={t("Every minute you practise, counted.")} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { k: "Practised", v: <Practised minutes={s.totalMinutes} />, sub: t("{time} this week", { time: minutesLabel(s.weeks.at(-1)?.minutes ?? 0, lang) }) },
          { k: "Sessions done", v: <Counter to={s.sessionsDone} />, sub: t("{n}% of planned", { n: Math.round(s.completion * 100) }) },
          { k: "Current streak", v: <span className="flex items-center gap-2"><FlameIcon lit={s.streak.today} size={38} /><Counter to={s.streak.current} /></span>, sub: t("Best: {n}", { n: s.streak.best }) },
          { k: "Total XP", v: <Counter to={s.xp} />, sub: t("Level {n}", { n: s.level.level }) },
        ].map((c, i) => (
          <motion.div key={c.k} initial={{ y: 10 }} animate={{ y: 0 }} transition={{ delay: i * 0.06 }} className="card p-5">
            <div className="text-[13px] text-muted">{t(c.k)}</div>
            <div className="mt-2 text-[38px] font-bold leading-none tracking-[-0.04em] text-ink">{c.v}</div>
            <div className="mt-2 text-[13px] text-faint">{c.sub}</div>
          </motion.div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="card min-w-0 p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[17px] font-semibold">{t("Minutes per week")}</h2>
            <span className="text-[13px] text-faint">{t("last 12 weeks")}</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ left: -18, right: 0, top: 6, bottom: 0 }}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 11 }} />
                <Tooltip cursor={{ fill: "var(--wash)" }} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 14, fontSize: 13 }} labelStyle={{ color: "var(--ink)" }} formatter={(v) => [minutesLabel(Number(v), lang), t("Practised")]} />
                <Bar dataKey="minutes" fill="var(--accent)" radius={[8, 8, 3, 3]} animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-4 text-[17px] font-semibold">{t("By hobby")}</h2>
          <div className="flex items-center gap-5">
            <Ring value={s.completion} size={110} stroke={10}>
              <div className="text-center">
                <div className="text-[24px] font-bold text-ink">{Math.round(s.completion * 100)}%</div>
                <div className="text-[11px] text-faint">{t("done")}</div>
              </div>
            </Ring>
            <div className="min-w-0 flex-1 space-y-3">
              {s.byHobby.length ? (
                s.byHobby.map((h) => (
                  <div key={h.hobby}>
                    <div className="flex justify-between text-[13px]">
                      <span className="font-medium text-ink">{t(h.hobby)}</span>
                      <span className="text-muted">{minutesLabel(h.minutes, lang)}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-wash">
                      <motion.div className="h-full rounded-full" style={{ background: h.color }} initial={{ width: 0 }} animate={{ width: `${(h.minutes / totalByHobby) * 100}%` }} transition={{ duration: 1 }} />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-[14px] text-muted">{t("Finish a session to see it here.")}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="card min-w-0 p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[17px] font-semibold">{t("Practice heatmap")}</h2>
            <span className="text-[13px] text-faint">{t("20 weeks")}</span>
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto no-scrollbar">
            {cells.map((d, k) => (
              <motion.span key={d} title={d} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: k * 0.003 }} className="size-[14px] rounded-[4px]" style={{ background: days.has(d) ? "var(--accent)" : "var(--wash)" }} />
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 text-[17px] font-semibold">{t("Recent XP")}</h2>
          <div className="space-y-2">
            {s.recentXp.map((x) => (
              <div key={x.id} className="flex items-center justify-between gap-3 text-[14px]">
                <span className="truncate text-body">{x.label || t(x.kind)}</span>
                <span className={x.points >= 0 ? "font-semibold text-accent-deep" : "text-faint"}>
                  {x.points >= 0 ? "+" : ""}
                  {x.points}
                </span>
              </div>
            ))}
            {!s.recentXp.length && <p className="text-[14px] text-muted">{t("No XP yet.")}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

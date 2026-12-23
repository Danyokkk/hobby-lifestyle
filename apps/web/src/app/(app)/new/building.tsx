"use client";
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Pencil } from "lucide-react";
import { Hot } from "@/components/app/page";
import { useDayName } from "@/components/app/when";
import { spotlight } from "@/components/guide/bus";
import type { Answers } from "@/components/start/questions";
import { Button } from "@/components/ui/button";
import { bigCelebration } from "@/lib/celebrate";
import { plural } from "@/lib/i18n";
import { useLang, useT } from "@/lib/i18n-client";
import { ease } from "@/lib/motion";

type WeekView = { week: number; milestone: { title: string; detail: string }; sessions: { title: string }[] };
type Saved = { goalId: string; sessions: number; weeks: number; first: { date: string; start: string } | null; fallback: boolean };
type PlanEvent = { type: string; text?: string; title?: string; week?: WeekView | number; message?: string; goalId?: string; sessions?: number; weeks?: number; first?: Saved["first"] };

/** The plan being written, week by week, and then where it starts. */
export function Building({ answers, first, kept, auto, onSaved, onOpen, onEdit }: { answers: Answers; first: boolean; kept: boolean; auto: boolean; onSaved: () => void; onOpen: (goalId: string) => void; onEdit: () => void }) {
  const t = useT();
  const lang = useLang();
  const day = useDayName();
  const reduce = useReducedMotion();
  const [summary, setSummary] = React.useState("");
  const [weeks, setWeeks] = React.useState<WeekView[]>([]);
  const [outline, setOutline] = React.useState<{ week: number; title: string }[]>([]);
  const [saved, setSaved] = React.useState<Saved | null>(null);
  const [error, setError] = React.useState("");
  const cb = React.useRef({ onOpen, onSaved });
  React.useEffect(() => {
    cb.current = { onOpen, onSaved };
  });
  // Built by the coach: point at the result, then open it.
  React.useEffect(() => {
    if (!auto || !saved) return;
    spotlight("open-plan", t("Your plan is ready. Opening it…"));
    const id = setTimeout(() => {
      spotlight(null);
      cb.current.onOpen(saved.goalId);
    }, 1800);
    return () => clearTimeout(id);
  }, [auto, saved, t]);

  React.useEffect(() => {
    // Runs once in production; in development React runs it twice and the first request is aborted.
    const ctrl = new AbortController();
    let fallback = false;
    const read = (ev: PlanEvent) => {
      if (ev.type === "summary") setSummary(ev.text ?? "");
      if (ev.type === "milestone" && typeof ev.week === "number") {
        const m = { week: ev.week, title: ev.title ?? "" };
        setOutline((o) => [...o.filter((x) => x.week !== m.week), m].sort((a, b) => a.week - b.week));
      }
      if (ev.type === "week" && ev.week && typeof ev.week === "object") {
        const wk = ev.week;
        setWeeks((w) => [...w.filter((x) => x.week !== wk.week), wk].sort((a, b) => a.week - b.week));
      }
      if (ev.type === "fallback") fallback = true;
      if (ev.type === "error") setError(ev.message ?? "Could not build the plan.");
      if (ev.type === "saved" && ev.goalId) {
        setSaved({ goalId: ev.goalId, sessions: ev.sessions ?? 0, weeks: ev.weeks ?? 0, first: ev.first ?? null, fallback });
        cb.current.onSaved();
        bigCelebration();
      }
    };
    (async () => {
      try {
        const res = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...answers, free: undefined, useAi: true, first, kept }), signal: ctrl.signal });
        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          return setError(j.error ?? "Could not build the plan.");
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i);
            buf = buf.slice(i + 1);
            if (line.trim()) read(JSON.parse(line) as PlanEvent);
          }
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("The connection dropped. Try again.");
      }
    })();
    return () => ctrl.abort();
  }, [answers, first, kept]);

  const total = Math.max(outline.length, weeks.length);
  const rows = [...new Set([...outline, ...weeks].map((x) => x.week))].sort((a, b) => a - b);
  return (
    <div className="mx-auto w-full max-w-[720px] pb-10 text-center">
      <motion.div className="orb mx-auto grid size-16 place-items-center rounded-full" animate={reduce ? undefined : saved ? { scale: [1, 1.15, 1] } : { scale: [1, 1.07, 1] }} transition={{ duration: saved ? 0.5 : 2.2, repeat: saved ? 0 : Infinity }}>
        {saved && <Check className="size-7 text-white" strokeWidth={3} aria-hidden />}
      </motion.div>
      <h1 className="display mt-7 text-balance" aria-live="polite">
        {error && !saved ? (
          t("That did not work.")
        ) : saved ? (
          <>
            {t("Your plan is")} <Hot>{t("ready.")}</Hot>
          </>
        ) : (
          <>
            {t("Building")} <Hot>{t("your plan…")}</Hot>
          </>
        )}
      </h1>
      <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-muted [overflow-wrap:anywhere]">
        {error && !saved
          ? t(error)
          : saved
            ? `${t("{sessions} over {weeks}.", {
                sessions: `${saved.sessions} ${plural(saved.sessions, lang, ["session", "sessions"], ["занятие", "занятия", "занятий"])}`,
                weeks: `${saved.weeks} ${plural(saved.weeks, lang, ["week", "weeks"], ["неделю", "недели", "недель"])}`,
              })} ${saved.first ? t("The first one: {day} at {time}.", { day: day(saved.first.date), time: saved.first.start }) : ""}`
            : summary || t("“{goal}”, {n} times a week, {min} minutes each.", { goal: answers.target, n: answers.perWeek, min: answers.minutes })}
      </p>
      {saved && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
          <Button variant="accent" size="xl" data-guide="open-plan" className="mt-8 max-sm:w-full" onClick={() => onOpen(saved.goalId)}>
            {first ? t("Go to my first session") : t("Open my plan")} <ArrowRight />
          </Button>
          {saved.fallback && <p className="mt-4 text-[14px] text-muted">{t("Your coach is busy, so this plan comes from our own lessons. Ask the coach any time to change it.")}</p>}
        </motion.div>
      )}
      {error && !saved && (
        <Button variant="accent" size="xl" className="mt-8" onClick={onEdit}>
          <Pencil /> {t("Change my goal")}
        </Button>
      )}

      {!error && (
        <ol className="panel mt-10 divide-y divide-line px-5 text-left sm:px-8">
          <AnimatePresence initial={false}>
            {rows.map((n) => {
              const w = weeks.find((x) => x.week === n);
              const title = w?.milestone.title ?? outline.find((o) => o.week === n)?.title ?? "";
              return (
                <motion.li key={n} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, ease }} className="flex gap-4 py-4 sm:gap-6">
                  <span className="w-16 shrink-0 pt-0.5 text-[14px] text-muted">{t("Week {n}", { n })}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[16px] font-medium text-ink">{title}</span>
                    {w ? <span className="mt-1 block break-words text-[14px] leading-relaxed text-muted">{[...new Set(w.sessions.map((s) => s.title))].join(", ")}</span> : <span className="skeleton mt-2 block h-4 w-3/4 rounded-full" />}
                  </span>
                </motion.li>
              );
            })}
          </AnimatePresence>
          {!saved &&
            Array.from({ length: Math.max(0, 3 - total) }).map((_, i) => (
              <li key={`s${i}`} className="flex gap-6 py-5" aria-hidden>
                <span className="skeleton h-5 w-14 rounded-full" />
                <span className="skeleton h-5 flex-1 rounded-full" />
              </li>
            ))}
        </ol>
      )}
    </div>
  );
}

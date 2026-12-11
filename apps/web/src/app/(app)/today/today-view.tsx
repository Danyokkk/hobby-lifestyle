"use client";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import { plural } from "@/lib/i18n";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, CalendarPlus, CalendarX2, Clock, Flame, Play, Plus, Repeat, Sparkles, Target, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { AskIdea, CoachNote, dashboard, SessionWithGoal } from "@/server/data";
import { completeSessionAction, toggleHabitAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Badge, Empty, Ring } from "@/components/ui/primitives";
import { CheckBurst, FlameIcon } from "@/components/ui/animated-icon";
import { SessionSheet, formatDay } from "@/components/app/session-sheet";
import { QuickAdd } from "@/components/app/quick-add";
import { openAssistant } from "@/components/assistant/bus";
import { VoiceButton } from "@/components/voice/voice-button";
import { burst, originOf, rewardToast } from "@/lib/celebrate";
import { DAY_NAMES, addDays, cn, daysBetween, greeting, isoDate, minutesLabel, minutesToTime, parseIso, timeToMinutes, weekStart } from "@/lib/utils";
import { fadeUp, stagger } from "@/lib/motion";
import { useClientValue, useOpenRow, useSynced } from "@/lib/hooks";
import { HobbyIcon } from "@/components/ui/hobby-icon";

type Data = Awaited<ReturnType<typeof dashboard>>;

export function TodayView({ data, firstName }: { data: Data; firstName: string }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const [open, setOpen] = useOpenRow<SessionWithGoal>(data.weekRows, data.today, [data.next]);
  const today = isoDate();
  const hello = useClientValue(greeting, "Hello");
  const next = data.next;

  return (
    <motion.div variants={stagger(0.06)} initial="hidden" animate="show">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <motion.div variants={fadeUp}>
          <div className="eyebrow mb-2">{formatDay(today, locale)}</div>
          <h1 className="title break-words">
            {t(hello)}, {firstName}
          </h1>
          <p className="mt-2 text-[15px] text-muted">
            {data.week.planned
              ? t("{done} of {planned} sessions done this week · {time} practised", { done: data.week.done, planned: data.week.planned, time: minutesLabel(data.week.minutes, lang) })
              : t("No sessions this week yet.")}
          </p>
        </motion.div>
        <motion.div variants={fadeUp} className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => openAssistant()} data-tour="ask">
            <Sparkles className="text-accent" /> {t("Ask your coach")}</Button>
          <Button asChild>
            <Link href="/new">
              <Plus /> {t("New goal")}</Link>
          </Button>
        </motion.div>
      </div>

      {data.notes.length > 0 && (
        <motion.div variants={fadeUp} className="-mt-3 mb-6">
          <CoachNotes notes={data.notes} />
        </motion.div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          {/* Next up */}
          <motion.div variants={fadeUp} data-tour="next-up">
            {next ? <NextUp row={next} onOpen={() => setOpen(next)} /> : <NoNext />}
          </motion.div>

          {/* This week: a day strip, the chosen day's sessions below */}
          <motion.div variants={fadeUp}>
            <WeekCard
              rows={data.weekRows}
              onOpen={setOpen}
              goals={data.goals.map((g) => ({ id: g.goal.id, hobby: g.goal.hobby, emoji: g.goal.emoji }))}
              minutes={data.profile.sessionMinutes}
            />
          </motion.div>

          {/* Goals */}
          <motion.section variants={fadeUp}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[17px] font-semibold">{t("Your goals")}</h2>
              <Link href="/goals" className="text-[13px] text-muted hover:text-ink">
                {t("All goals →")}</Link>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.goals.map(({ goal, total, done, missed, timeFrac, next: gNext }) => {
                const left = Math.max(0, daysBetween(today, goal.deadline));
                const pct = total ? done / total : 0;
                const behind = timeFrac - pct > 0.15;
                return (
                  <Link key={goal.id} href={`/goals/${goal.id}`} className="card group relative overflow-hidden p-5 transition hover:border-line-strong">
                    <div
                      className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full opacity-[0.13] blur-2xl transition group-hover:opacity-25"
                      style={{ background: goal.color }}
                    />
                    <div className="flex items-start justify-between gap-3">
                      <HobbyIcon name={goal.hobby} value={goal.emoji} size="md" />
                      <Badge tone={left <= 7 ? "amber" : "neutral"}>{left} {plural(left, lang, ["day left", "days left"], ["день остался", "дня осталось", "дней осталось"])}</Badge>
                    </div>
                    <div className="mt-4 text-[13px] text-muted">{t(goal.hobby)}</div>
                    <div className="mt-0.5 line-clamp-2 break-words text-[17px] font-semibold leading-snug text-ink">{goal.target}</div>
                    <div className="mt-4 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-wash">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: goal.color }}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.round(pct * 100)}%` }}
                          transition={{ duration: 1, ease: [0.22, 0.7, 0.2, 1] }}
                        />
                      </div>
                      <span className="tabular text-[13px] font-medium text-ink">{Math.round(pct * 100)}%</span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-[12px]">
                      <span className="min-w-0 truncate text-muted">
                        {gNext ? (
                          <>
                            <Clock className="mr-1 inline size-3.5 -translate-y-px" />
                            {gNext.date === today ? t("Today") : gNext.date === addDays(today, 1) ? t("Tomorrow") : formatShort(gNext.date, locale)} {gNext.start} · {gNext.title}
                          </>
                        ) : (
                          t("No lessons ahead")
                        )}
                      </span>
                      <span className={cn("shrink-0 font-medium", missed || behind ? "text-amber" : "text-green")}>
                        {missed ? t("{n} to catch up", { n: missed }) : behind ? t("Behind pace") : t("On track")}
                      </span>
                    </div>
                  </Link>
                );
              })}
              {!data.goals.length && (
                <Empty icon={<Target />} title={t("Set a goal and your coach plans every session.")} action={<Button asChild><Link href="/new">{t("New goal")}</Link></Button>} />
              )}
            </div>
          </motion.section>
        </div>

        <div className="space-y-5">
          <motion.div variants={fadeUp} data-tour="streak">
            <StreakCard data={data} />
          </motion.div>
          <motion.div variants={fadeUp}>
            <HabitsCard habits={data.habits} />
          </motion.div>
          <motion.div variants={fadeUp}>
            <QuickAsk ideas={data.asks} />
          </motion.div>
        </div>
      </div>

      <SessionSheet row={open} open={!!open} onOpenChange={(v) => !v && setOpen(null)} />
    </motion.div>
  );
}

function NextUp({ row, onOpen }: { row: SessionWithGoal; onOpen: () => void }) {
  const t = useT();
  const locale = useLocale();
  const s = row.s;
  const today = isoDate();
  const when = s.date === today ? t("Today") : s.date === addDays(today, 1) ? t("Tomorrow") : formatDay(s.date, locale);
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-on-ink sm:p-8">
      <motion.div
        className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full blur-3xl"
        style={{ background: row.g.color }}
        animate={{ opacity: [0.35, 0.55, 0.35], scale: [1, 1.08, 1] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="grain pointer-events-none absolute inset-0" />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-on-ink/70">
          <span className="rounded-full bg-on-ink/10 px-2.5 py-1 font-medium text-on-ink">{t("Next up")}</span>
          <span className="inline-flex items-center gap-1.5">
            <HobbyIcon name={row.g.hobby} value={row.g.emoji} size="xs" framed={false} className="size-3.5" />
            {t(row.g.hobby)}
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" /> {when}, {s.start}–{minutesToTime(timeToMinutes(s.start) + s.minutes)}
          </span>
        </div>
        <h2 className="mt-4 max-w-2xl text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] text-on-ink sm:text-[38px] break-words">{s.title}</h2>
        {s.detail && <p className="mt-2 max-w-xl text-[15px] text-on-ink/70">{s.detail}</p>}
        {s.steps.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {s.steps.slice(0, 4).map((st, i) => (
              <span key={i} className="rounded-full border border-on-ink/15 px-3 py-1 text-[13px] text-on-ink/85">
                {st.title} · {st.minutes}′
              </span>
            ))}
          </div>
        )}
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild variant="accent" size="lg" data-tour="start-lesson">
            <Link href={`/lesson/${s.id}`}>
              <Play className="fill-current" /> {t("Start lesson")}</Link>
          </Button>
          <Button size="lg" onClick={onOpen} className="bg-on-ink/10 text-on-ink hover:bg-on-ink/15">
            {t("Details")}</Button>
        </div>
      </div>
    </div>
  );
}

function NoNext() {
  const t = useT();
  return (
    <div className="relative overflow-hidden rounded-[28px] border border-line bg-surface p-8">
      <div className="dotgrid pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative">
        <h2 className="text-[26px] font-semibold tracking-[-0.03em]">{t("All caught up")}</h2>
        <p className="mt-2 max-w-lg text-muted">{t("Nothing left on your plan. Set the next goal and your coach writes the next chapter.")}</p>
        <Button asChild className="mt-5" variant="accent">
          <Link href="/new">
            {t("New goal")}{" "}<ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function SessionRow({ row, onOpen }: { row: SessionWithGoal; onOpen: () => void }) {
  const t = useT();
  const router = useRouter();
  const [done, setDone] = useSynced(row.s.status === "done");
  const ref = React.useRef<HTMLButtonElement>(null);
  return (
    <motion.div layout className="group flex items-center gap-3 rounded-2xl border border-line p-3 transition hover:border-line-strong">
      <button
        ref={ref}
        aria-label={done ? t("Done") : t("Mark done")}
        disabled={done}
        onClick={async () => {
          setDone(true);
          burst(originOf(ref.current), 0.6);
          const r = await completeSessionAction(row.s.id);
          rewardToast(r?.reward, r?.milestone ? t("Milestone: {name}", { name: r.milestone }) : row.s.title);
          router.refresh();
        }}
      >
        <CheckBurst checked={done} color={row.g.color} />
      </button>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <div className={`truncate font-medium ${done ? "text-faint line-through" : "text-ink"}`}>{row.s.title}</div>
        <div className="flex items-center gap-1.5 text-[13px] text-muted">
          <HobbyIcon name={row.g.hobby} value={row.g.emoji} size="xs" framed={false} className="size-3.5" />
          <span className="truncate">{t(row.g.hobby)} · {row.s.start} · {row.s.minutes} {t("min")}</span>
        </div>
      </button>
      {!done && row.s.status !== "skipped" && (
        <Button asChild size="sm" variant="soft" className="opacity-0 transition group-hover:opacity-100 max-lg:opacity-100">
          <Link href={`/lesson/${row.s.id}`}>
            <Play className="fill-current" /> {t("Start")}</Link>
        </Button>
      )}
      {row.s.status === "skipped" && <Badge tone="amber">{t("Skipped")}</Badge>}
    </motion.div>
  );
}

function StreakCard({ data }: { data: Data }) {
  const t = useT();
  const lang = useLang();
  const today = isoDate();
  const monday = weekStart(today);
  const days = new Set<string>();
  for (const h of data.habits) h.days.forEach((d) => days.add(d));
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="eyebrow">{t("Streak")}</div>
          <div className="mt-1 flex items-center gap-2">
            <FlameIcon lit={data.streak.today} size={46} />
            <span className="tabular text-[40px] font-bold leading-none tracking-[-0.04em] text-ink">{data.streak.current}</span>
            <span className="text-[14px] text-muted">{plural(data.streak.current, lang, ["day", "days"], ["день", "дня", "дней"])}</span>
          </div>
          <div className="mt-1 text-[13px] text-faint">{t("Best")}{" "}{data.streak.best}</div>
        </div>
        <Ring value={data.level.progress} size={84} stroke={8}>
          <div className="text-center leading-none">
            <div className="text-[11px] text-faint">{t("Level")}</div>
            <div className="text-[22px] font-bold text-ink">{data.level.level}</div>
          </div>
        </Ring>
      </div>
      <div className="mt-5 grid grid-cols-7 gap-1.5">
        {DAY_NAMES.map((dn, i) => {
          const d = t(dn).charAt(0).toUpperCase();
          const date = addDays(monday, i);
          const lit = data.streak.current > 0 && date <= today && daysBetween(date, today) < data.streak.current;
          return (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <motion.div
                className="grid size-8 place-items-center rounded-full text-[12px]"
                style={{
                  background: lit ? "var(--accent)" : date === today ? "var(--accent-wash)" : "var(--wash)",
                  color: lit ? "#fff" : "var(--muted)",
                }}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.3 + i * 0.05, type: "spring", stiffness: 400, damping: 20 }}
              >
                {lit ? <Flame className="size-4" aria-hidden /> : null}
              </motion.div>
              <span className="text-[11px] text-faint">{d}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 text-[13px] text-muted">
        {data.level.next - data.level.into} {t("XP to level")}{" "}{data.level.level + 1}
      </div>
    </div>
  );
}

function HabitsCard({ habits }: { habits: Data["habits"] }) {
  const t = useT();
  const router = useRouter();
  const today = isoDate();
  const fromServer = React.useMemo(() => Object.fromEntries(habits.map((h) => [h.id, h.days.includes(today)])), [habits, today]);
  const [state, setState] = useSynced(fromServer);
  return (
    <div className="card p-5" data-tour="habits">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[17px] font-semibold">{t("Daily habits")}</h2>
        <Link href="/habits" className="text-[13px] text-muted hover:text-ink">
          {t("Manage →")}</Link>
      </div>
      {habits.length ? (
        <div className="space-y-1">
          {habits.map((h) => {
            const done = state[h.id] ?? false;
            return (
              <button
                key={h.id}
                aria-pressed={done}
                className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-wash"
                onClick={async (e) => {
                  const el = e.currentTarget.querySelector("span");
                  setState((s) => ({ ...s, [h.id]: !done }));
                  if (!done) burst(originOf(el), 0.4);
                  const r = await toggleHabitAction(h.id);
                  if (r?.reward) rewardToast(r.reward, h.title);
                  router.refresh();
                }}
              >
                <CheckBurst checked={done} color={h.color} size={24} />
                <HobbyIcon value={h.emoji} name={h.title} size="sm" />
                <span className={`flex-1 text-[14px] ${done ? "text-faint line-through" : "text-ink"}`}>{h.title}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[14px] text-muted">{t("Tiny daily habits keep a hobby alive between sessions.")}</p>
      )}
    </div>
  );
}

function QuickAsk({ ideas: raw }: { ideas: AskIdea[] }) {
  const t = useT();
  const [text, setText] = React.useState("");
  const ideas = raw.map((i) => t(i.text, i.hobby ? { hobby: t(i.hobby) } : undefined));
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="orb grid size-7 place-items-center rounded-full">
          <Sparkles className="size-3.5 text-white" />
        </span>
        <h2 className="text-[17px] font-semibold">{t("Ask your coach")}</h2>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) openAssistant(text.trim());
          setText("");
        }}
        className="flex items-center gap-2 rounded-full border border-line-strong p-1 pl-4 focus-within:border-ink"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("Type or talk…")}
          className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-faint"
        />
        <VoiceButton size="sm" onInterim={setText} onText={(t) => openAssistant(t, { voice: true })} />
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {ideas.map((i) => (
          <button key={i} onClick={() => openAssistant(i)} className="rounded-full border border-line px-3 py-1.5 text-[12px] text-body transition hover:border-line-strong hover:text-ink">
            {i}
          </button>
        ))}
      </div>
    </div>
  );
}

function formatShort(date: string, locale?: string) {
  return parseIso(date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

const NOTE_STYLE: Record<CoachNote["kind"], { icon: LucideIcon; tone: string }> = {
  streak: { icon: Flame, tone: "bg-accent-wash text-accent-deep" },
  missed: { icon: CalendarX2, tone: "bg-amber-bg text-amber" },
  pace: { icon: TrendingDown, tone: "bg-amber-bg text-amber" },
  ahead: { icon: TrendingUp, tone: "bg-green-bg text-green" },
  calendar: { icon: CalendarPlus, tone: "bg-wash text-ink" },
  rhythm: { icon: Repeat, tone: "bg-wash text-ink" },
};

/** The coach's notes: up to three things that matter right now, each with the one tap that handles it. */
function CoachNotes({ notes }: { notes: CoachNote[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0">
      {notes.map((n, i) => {
        const st = NOTE_STYLE[n.kind];
        const vars: Record<string, string | number> = { ...n.vars };
        if (n.hobbyVar && typeof vars[n.hobbyVar] === "string") vars[n.hobbyVar] = t(String(vars[n.hobbyVar]));
        if (n.weekday !== undefined) vars.day = new Date(2024, 0, 1 + n.weekday).toLocaleDateString(locale, { weekday: "long" });
        const act = n.action;
        return (
          <motion.div
            key={n.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.06 }}
            className={cn("flex min-w-[86%] snap-start items-center gap-3 rounded-2xl border border-line bg-surface p-3 md:min-w-0", notes.length === 1 && "min-w-full")}
          >
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", st.tone)}>
              <st.icon className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1 text-[13px] leading-snug text-body">{t(n.text, vars)}</span>
            {act && (
              <button
                onClick={() => (act.href ? router.push(act.href) : act.ask ? openAssistant(t(act.ask, vars)) : undefined)}
                className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-[12px] font-medium text-on-ink transition hover:opacity-85"
              >
                {t(act.label)}
              </button>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

/** Mon–Sun with a dot per session (filled = done, ring = planned, faded = missed); tap a day to see it. */
function WeekCard({ rows, onOpen, goals, minutes }: { rows: SessionWithGoal[]; onOpen: (r: SessionWithGoal) => void; goals: { id: string; hobby: string; emoji: string }[]; minutes: number }) {
  const t = useT();
  const locale = useLocale();
  const today = isoDate();
  const monday = weekStart(today);
  const [day, setDay] = React.useState(today);
  const list = rows.filter((r) => r.s.date === day);
  const done = rows.filter((r) => r.s.status === "done").length;
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[17px] font-semibold">{t("This week")}</h2>
        <span className="flex items-center gap-3 text-[13px] text-muted">
          <span className="tabular">{t("{done} of {total} done", { done, total: rows.length })}</span>
          <Link href="/calendar" className="hover:text-ink">
            {t("Calendar →")}
          </Link>
        </span>
      </div>
      <div className="mb-3">
        <QuickAdd goals={goals} defaultMinutes={minutes} onAdded={(d) => d >= monday && d <= addDays(monday, 6) && setDay(d)} />
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(monday, i);
          const dayRows = rows.filter((r) => r.s.date === d);
          const sel = d === day;
          return (
            <button
              key={d}
              onClick={() => setDay(d)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-2xl py-2 transition",
                sel ? "bg-ink text-on-ink" : d === today ? "bg-accent-wash text-ink" : "text-muted hover:bg-wash",
              )}
            >
              <span className="text-[11px] uppercase tracking-wide opacity-70">{parseIso(d).toLocaleDateString(locale, { weekday: "short" }).replace(".", "")}</span>
              <span className="text-[16px] font-semibold tabular">{parseIso(d).getDate()}</span>
              <span className="flex h-2 items-center gap-0.5">
                {dayRows.slice(0, 3).map((r) => (
                  <span
                    key={r.s.id}
                    className={cn("size-1.5 rounded-full", r.s.status === "planned" && d < today && "opacity-30")}
                    style={r.s.status === "done" ? { background: r.g.color } : { boxShadow: `inset 0 0 0 1.5px ${r.g.color}` }}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 space-y-2">
        {list.length ? (
          list.map((r) => <SessionRow key={r.s.id} row={r} onOpen={() => onOpen(r)} />)
        ) : (
          <p className="px-1 py-2 text-[14px] text-muted">{day === today ? t("Nothing planned today. A rest day counts too.") : t("Nothing planned that day.")}</p>
        )}
      </div>
    </section>
  );
}

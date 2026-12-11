"use client";
import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, CalendarClock, Check, Clock, ExternalLink, GraduationCap, Play, RefreshCw, Sparkles, Tv, Youtube } from "lucide-react";
import type { LibraryItem } from "@hobby/db";
import type { goalDetail, SessionWithGoal } from "@/server/data";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import { plural } from "@/lib/i18n";
import { useNow } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { cn, daysBetween, hostOf, isoDate, minutesToTime, parseIso, timeToMinutes, youtubeId } from "@/lib/utils";

type Detail = NonNullable<Awaited<ReturnType<typeof goalDetail>>>;
type Session = Detail["sessions"][number];

const at = (s: Session) => parseIso(s.date).getTime() + timeToMinutes(s.start) * 60_000;

/** "in 2 h 15 min", "Tomorrow at 18:30", "Friday 18 December at 18:30" */
function useWhen() {
  const t = useT();
  const locale = useLocale();
  return (s: Session, now: number) => {
    const start = at(s);
    const end = start + s.minutes * 60_000;
    if (now >= start && now < end) return t("Happening now");
    const mins = Math.round((start - now) / 60_000);
    const today = isoDate(new Date(now));
    if (s.date === today && mins > 0) {
      const h = Math.floor(mins / 60);
      return h ? t("in {h} h {m} min", { h, m: mins % 60 }) : t("in {m} min", { m: mins });
    }
    const day = daysBetween(today, s.date) === 1 ? t("Tomorrow") : parseIso(s.date).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
    return t("{day} at {time}", { day, time: s.start });
  };
}

export function GoalDashboard({ detail, onOpen }: { detail: Detail; onOpen: (row: SessionWithGoal) => void }) {
  const t = useT();
  const lang = useLang();
  const now = useNow(30_000);
  const when = useWhen();
  const { goal, sessions, milestones } = detail;
  const g = { hobby: goal.hobby, emoji: goal.emoji, color: goal.color, status: goal.status };
  const today = isoDate(now ? new Date(now) : undefined);
  const upcoming = sessions.filter((s) => s.status === "planned" && (now ? at(s) + s.minutes * 60_000 > now : s.date >= today));
  const next = upcoming[0];
  const done = sessions.filter((s) => s.status === "done").length;
  const missed = sessions.filter((s) => s.status === "planned" && !upcoming.includes(s)).length;
  const pct = sessions.length ? done / sessions.length : 0;
  const daysLeft = Math.max(0, daysBetween(today, goal.deadline));
  const week = Math.max(1, Math.min(goal.weeks, Math.floor(daysBetween(goal.startDate, today) / 7) + 1));
  const thisWeek = sessions.filter((s) => s.week === week);
  const focus = milestones.find((m) => m.week === week);

  return (
    <div className="mb-8 space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Next lesson */}
        <div className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-on-ink sm:p-7">
          <motion.div
            className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full blur-3xl"
            style={{ background: goal.color }}
            animate={{ opacity: [0.35, 0.55, 0.35], scale: [1, 1.08, 1] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          />
          <div className="grain pointer-events-none absolute inset-0" />
          {next ? (
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-on-ink/70">
                <span className="rounded-full bg-on-ink/10 px-2.5 py-1 font-medium text-on-ink">{t("Next lesson")}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" /> {next.start}–{minutesToTime(timeToMinutes(next.start) + next.minutes)} · {t("Week")} {next.week}
                </span>
              </div>
              <div className="mt-4 text-[15px] font-medium" style={{ color: goal.color }} suppressHydrationWarning>
                {now ? when(next, now) : " "}
              </div>
              <h2 className="mt-1 text-[28px] font-semibold leading-[1.08] tracking-[-0.03em] text-on-ink break-words sm:text-[34px]">{next.title}</h2>
              {next.detail && <p className="mt-2 line-clamp-2 max-w-xl text-[14px] text-on-ink/70">{next.detail}</p>}
              {next.steps.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {next.steps.slice(0, 4).map((st, i) => (
                    <span key={i} className="rounded-full border border-on-ink/15 px-2.5 py-0.5 text-[12px] text-on-ink/85">
                      {st.title} · {st.minutes}′
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button asChild variant="accent" size="lg">
                  <Link href={`/lesson/${next.id}`} data-guide="goal-next-lesson">
                    <Play className="fill-current" /> {t("Start lesson")}
                  </Link>
                </Button>
                <Button size="lg" onClick={() => onOpen({ s: next, g })} className="bg-on-ink/10 text-on-ink hover:bg-on-ink/15">
                  <CalendarClock /> {t("Move or details")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="relative">
              <span className="rounded-full bg-on-ink/10 px-2.5 py-1 text-[13px] font-medium text-on-ink">{t("Next lesson")}</span>
              <h2 className="mt-4 text-[28px] font-semibold tracking-[-0.03em]">{done === sessions.length ? t("Every lesson done 🎉") : t("No lessons ahead")}</h2>
              <p className="mt-2 max-w-md text-[14px] text-on-ink/70">{t("Ask your coach for the next chapter, or set a new goal.")}</p>
            </div>
          )}
        </div>

        {/* Pace */}
        <div className="card flex flex-col p-5">
          <div className="flex items-center gap-4">
            <Ring pct={pct} color={goal.color} />
            <div>
              <div className="text-[13px] text-faint">{t("Progress")}</div>
              <div className="text-[26px] font-semibold tracking-[-0.03em] text-ink tabular">{Math.round(pct * 100)}%</div>
              <div className={cn("mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium", missed ? "text-amber" : "text-green")}>
                {missed ? `${missed} ${plural(missed, lang, ["session to catch up", "sessions to catch up"], ["занятие наверстать", "занятия наверстать", "занятий наверстать"])}` : (<><Check className="size-3.5" /> {t("On track")}</>)}
              </div>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
            {[
              [t("Done"), `${done}/${sessions.length}`],
              [t("This week"), `${thisWeek.filter((s) => s.status === "done").length}/${thisWeek.length}`],
              [t("Days left"), String(daysLeft)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[12px] text-faint">{k}</dt>
                <dd className="text-[18px] font-semibold text-ink tabular">{v}</dd>
              </div>
            ))}
          </dl>
          {focus && (
            <div className="mt-4 rounded-2xl bg-wash p-3">
              <div className="text-[12px] text-faint">
                {t("Week")} {week} · {t("focus")}
              </div>
              <div className="text-[14px] font-medium text-ink">{focus.title}</div>
            </div>
          )}
        </div>
      </div>

      {/* This week */}
      {thisWeek.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between px-1">
            <span className="text-[14px] font-semibold text-ink">{t("This week")}</span>
            <span className="text-[12px] text-faint">{t("Week")} {week} / {goal.weeks}</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {thisWeek.map((s) => (
              <button key={s.id} onClick={() => onOpen({ s, g })} className={cn("flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition hover:border-line-strong", s.id === next?.id ? "border-accent/40 bg-accent-wash" : "border-line")}>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold", s.status === "done" ? "text-white" : "bg-wash text-muted")} style={s.status === "done" ? { background: goal.color } : undefined}>
                  {s.status === "done" ? <Check className="size-4" strokeWidth={3} /> : parseIso(s.date).getDate()}
                </span>
                <span className="min-w-0">
                  <span className={cn("block truncate text-[14px] font-medium text-ink", s.status === "skipped" && "line-through text-faint")}>{s.title}</span>
                  <span className="text-[12px] text-faint" suppressHydrationWarning>
                    {parseIso(s.date).toLocaleDateString(undefined, { weekday: "short" })} · {s.start} · {s.minutes} {t("min")}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Library goalId={goal.id} initial={goal.library} ready={Boolean(goal.libraryAt)} week={week} />
    </div>
  );
}

function Ring({ pct, color }: { pct: number; color: string }) {
  const R = 30;
  const C = 2 * Math.PI * R;
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" className="-rotate-90 shrink-0">
      <circle cx="38" cy="38" r={R} stroke="var(--line)" strokeWidth="8" fill="none" />
      <motion.circle cx="38" cy="38" r={R} stroke={color} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - pct) }} transition={{ duration: 1.1, ease: [0.22, 0.7, 0.2, 1] }} />
    </svg>
  );
}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "video", label: "Videos" },
  { key: "course", label: "Courses" },
  { key: "more", label: "Channels and more" },
] as const;

function Library({ goalId, initial, ready, week }: { goalId: string; initial: LibraryItem[]; ready: boolean; week: number }) {
  const t = useT();
  const [items, setItems] = React.useState(initial);
  const [loading, setLoading] = React.useState(!ready || !initial.length);
  const [failed, setFailed] = React.useState(false);
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number]["key"]>("all");

  const apply = (list: LibraryItem[] | null) => {
    if (list) setItems(list);
    setFailed(!list?.length);
    setLoading(false);
  };
  React.useEffect(() => {
    if (ready && initial.length) return;
    let live = true;
    requestLibrary(goalId, false).then((list) => {
      if (!live) return;
      if (list) setItems(list);
      setFailed(!list?.length);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [goalId, ready, initial.length]);
  const load = (refresh: boolean) => {
    setLoading(true);
    setFailed(false);
    void requestLibrary(goalId, refresh).then(apply);
  };

  const shown = items
    .filter((x) => (filter === "all" ? true : filter === "more" ? x.kind !== "video" && x.kind !== "course" : x.kind === filter))
    .sort((a, b) => Number(b.week === week) - Number(a.week === week));

  return (
    <section className="card p-4 sm:p-5" data-guide="goal-library">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-wash text-accent-deep">
            <GraduationCap className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-ink">{t("Your coach's library")}</h2>
            <p className="text-[13px] text-muted">{t("Free courses and video lessons picked for this plan. Every link checked.")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.key} onClick={() => setFilter(f.key)} className={cn("h-8 rounded-full px-3 text-[13px] transition", filter === f.key ? "bg-ink text-on-ink" : "text-muted hover:bg-wash hover:text-ink")}>
              {t(f.label)}
            </button>
          ))}
          <button onClick={() => load(true)} disabled={loading} aria-label={t("Find new ones")} title={t("Find new ones")} className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink disabled:opacity-50">
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {loading && !items.length ? (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <p className="mb-3 flex items-center gap-2 text-[13px] text-muted">
              <Sparkles className="size-4 animate-pulse text-accent" /> {t("Your coach is searching the web for the best free lessons…")}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-line">
                  <div className="aspect-video animate-pulse bg-wash" />
                  <div className="space-y-2 p-3">
                    <div className="h-3.5 w-4/5 animate-pulse rounded bg-wash" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-wash" />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        ) : failed && !items.length ? (
          <motion.p key="failed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 text-[14px] text-muted">
            {t("The library could not be filled right now.")}{" "}
            <button onClick={() => load(true)} className="font-medium text-accent-deep underline underline-offset-2">
              {t("Try again")}
            </button>
          </motion.p>
        ) : (
          <motion.div key="items" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {shown.map((x, i) => (
              <LibraryCard key={x.url} x={x} i={i} current={x.week === week} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function LibraryCard({ x, i, current }: { x: LibraryItem; i: number; current: boolean }) {
  const t = useT();
  const vid = youtubeId(x.url);
  const Icon = x.kind === "video" ? Youtube : x.kind === "course" ? GraduationCap : x.kind === "channel" ? Tv : BookOpen;
  return (
    <motion.a
      href={x.url}
      target="_blank"
      rel="noreferrer"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 8) * 0.04 }}
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)]"
    >
      {vid ? (
        <div className="relative aspect-video overflow-hidden bg-wash">
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnails, any size */}
          <img src={`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
          <span className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/20">
            <span className="grid size-11 place-items-center rounded-full bg-black/60 text-white opacity-90 backdrop-blur transition group-hover:scale-110">
              <Play className="size-4 translate-x-px fill-current" />
            </span>
          </span>
        </div>
      ) : (
        <div className="flex aspect-[16/6] items-center gap-3 bg-gradient-to-br from-accent-wash to-surface-2 px-4">
          <span className="grid size-10 place-items-center rounded-xl bg-surface text-accent-deep shadow-sm">
            <Icon className="size-5" />
          </span>
          <span className="min-w-0 truncate text-[13px] font-medium text-muted">{x.source || hostOf(x.url)}</span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={x.kind === "video" ? "red" : x.kind === "course" ? "accent" : "neutral"}>{t(KIND_LABEL[x.kind])}</Badge>
          {x.week > 0 && <Badge tone={current ? "green" : "neutral"}>{current ? t("This week") : `${t("Week")} ${x.week}`}</Badge>}
          {x.free && <span className="text-[11px] font-medium text-green">{t("Free")}</span>}
        </div>
        <div className="mt-2 line-clamp-2 text-[14px] font-medium leading-snug text-ink wrap-anywhere" title={x.title}>{x.title}</div>
        {x.why && <p className="mt-1 line-clamp-2 text-[12px] text-muted wrap-anywhere">{x.why}</p>}
        <div className="mt-auto flex items-center gap-1 pt-2 text-[12px] text-faint">
          {vid && <span className="truncate">{x.source}</span>}
          <ExternalLink className="ml-auto size-3.5 shrink-0" />
        </div>
      </div>
    </motion.a>
  );
}

const KIND_LABEL: Record<LibraryItem["kind"], string> = {
  video: "Video",
  course: "Course",
  channel: "Channel",
  article: "Article",
  app: "App",
  book: "Book",
};

async function requestLibrary(goalId: string, refresh: boolean): Promise<LibraryItem[] | null> {
  try {
    const r = await fetch(`/api/goals/${goalId}/library${refresh ? "?refresh=1" : ""}`, { method: "POST" });
    return ((await r.json()) as { items?: LibraryItem[] }).items ?? null;
  } catch {
    return null;
  }
}

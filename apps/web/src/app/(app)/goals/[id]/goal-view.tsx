"use client";
import { useT, useLocale } from "@/lib/i18n-client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Archive, BookOpen, CalendarDays, CalendarPlus, Check, Flag, Play, Repeat, Trash2, Trophy } from "lucide-react";
import type { goalDetail, SessionWithGoal } from "@/server/data";
import { archiveGoalAction, deleteGoalAction, moveSkillAction } from "@/app/actions";
import { PageHeader } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Badge, Segmented } from "@/components/ui/primitives";
import { SessionSheet, formatDay } from "@/components/app/session-sheet";
import { GoalDashboard } from "./goal-dashboard";
import { AddToCalendar } from "./add-to-calendar";
import { bigCelebration } from "@/lib/celebrate";
import { cn, daysBetween } from "@/lib/utils";
import { useOpenRow, useSynced } from "@/lib/hooks";
import { useToday } from "@/lib/today-client";

type Detail = NonNullable<Awaited<ReturnType<typeof goalDetail>>>;
const STAGES = [
  { key: "todo", label: "To learn", icon: BookOpen },
  { key: "practicing", label: "Practising", icon: Repeat },
  { key: "mastered", label: "Mastered", icon: Trophy },
] as const;

export function GoalView({ detail, fresh, google, calendarJustConnected }: { detail: Detail; fresh: boolean; google: boolean; calendarJustConnected: boolean }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const { goal, milestones, sessions } = detail;
  const [tab, setTab] = React.useState<"plan" | "skills" | "sessions">("plan");
  // Rows for the drawer, rebuilt only when the server sends fresh sessions.
  const rows = React.useMemo<SessionWithGoal[]>(() => {
    const g = { hobby: goal.hobby, emoji: goal.emoji, color: goal.color, status: goal.status };
    return sessions.map((s) => ({ s, g }));
  }, [sessions, goal.hobby, goal.emoji, goal.color, goal.status]);
  const [open, setOpen] = useOpenRow(rows);
  const [skills, setSkills] = useSynced(detail.skills);
  const [confirm, setConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      toast.error(t("That did not work. Try again."));
      setBusy(false);
    }
  };
  // Right after the plan is built (or back from connecting Google): offer to put it in a calendar.
  const [calendarOpen, setCalendarOpen] = React.useState(fresh || calendarJustConnected);
  React.useEffect(() => {
    // No confetti here: the plan-ready screen just celebrated it.
    if (fresh || calendarJustConnected) router.replace(`/goals/${goal.id}`, { scroll: false });
  }, [fresh, calendarJustConnected, goal.id, router]);

  const today = useToday();
  const g = { hobby: goal.hobby, emoji: goal.emoji, color: goal.color, status: goal.status };
  const currentWeek = Math.max(1, Math.min(goal.weeks, Math.floor(daysBetween(goal.startDate, today) / 7) + 1));

  return (
    <div>
      <PageHeader
        eyebrow={`${t(goal.hobby)} · ${t(goal.level)}`}
        title={goal.target}
        subtitle={goal.summary}
        actions={
          <>
            <Button variant="outline" data-guide="goal-add-calendar" onClick={() => setCalendarOpen(true)}>
              <CalendarPlus /> <span className="max-sm:sr-only">{t("Add to calendar")}</span></Button>
            <Button variant="ghost" onClick={() => router.push(`/calendar?view=month&date=${today}`)}>
              <CalendarDays /> <span className="max-sm:sr-only">{t("Calendar")}</span></Button>
            {confirm ? (
              <>
                <Button variant="danger" disabled={busy} onClick={() => run(async () => { await deleteGoalAction(goal.id); toast(t("Goal deleted")); router.push("/goals"); })}>
                  {t("Delete for good")}</Button>
                <Button variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>{t("Keep")}</Button>
              </>
            ) : (
              <>
                <Button variant="ghost" disabled={busy} data-guide="goal-archive" onClick={() => run(async () => { await archiveGoalAction(goal.id); toast(t("Goal archived")); router.push("/goals"); })}>
                  <Archive /> <span className="max-sm:sr-only">{t("Archive")}</span></Button>
                <Button variant="ghost" data-guide="goal-delete" onClick={() => setConfirm(true)}>
                  <Trash2 /> <span className="max-sm:sr-only">{t("Delete")}</span></Button>
              </>
            )}
          </>
        }
      />

      <GoalDashboard detail={detail} onOpen={setOpen} />

      <h2 className="mb-3 text-[18px] font-semibold tracking-[-0.02em] text-ink">{t("The whole plan")}</h2>
      <Segmented
        className="mb-6"
        value={tab}
        onChange={setTab}
        layoutId="goal-tab"
        options={[
          { value: "plan", label: t("Milestones") },
          { value: "skills", label: t("Skill board") },
          { value: "sessions", label: t("Sessions") },
        ]}
      />

      {tab === "plan" && (
        <div className="relative pl-8">
          <div className="absolute bottom-3 left-[13px] top-3 w-0.5 bg-line" />
          <motion.div className="absolute left-[13px] top-3 w-0.5 origin-top" style={{ background: goal.color }} initial={{ height: 0 }} animate={{ height: `${(milestones.filter((m) => m.done).length / Math.max(1, milestones.length)) * 100}%` }} transition={{ duration: 1.2 }} />
          <div className="space-y-4">
            {milestones.map((m, i) => {
              const weekSessions = sessions.filter((s) => s.week === m.week);
              const isNow = m.week === currentWeek;
              return (
                <motion.div key={m.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
                  <span className={cn("absolute -left-8 top-4 grid size-7 place-items-center rounded-full border-2 bg-surface text-[11px] font-bold", m.done ? "text-white" : isNow ? "text-ink" : "text-faint")} style={{ borderColor: m.done || isNow ? goal.color : "var(--line-strong)", background: m.done ? goal.color : undefined }}>
                    {m.done ? <Check className="size-3.5" strokeWidth={3} /> : m.week}
                  </span>
                  <div className={cn("card p-5", isNow && "border-line-heavy shadow-[0_0_0_4px_var(--wash)]")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] text-faint">{t("Week")}{" "}{m.week}</span>
                      {isNow && <Badge tone="accent">{t("This week")}</Badge>}
                      {m.done && <Badge tone="green"><Flag /> {t("Reached")}</Badge>}
                    </div>
                    <div className="mt-1 break-words text-[17px] font-semibold text-ink">{m.title}</div>
                    {m.detail && <p className="mt-1 text-[14px] text-muted">{m.detail}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {weekSessions.map((s) => (
                        <button key={s.id} onClick={() => setOpen({ s, g })} className={cn("rounded-full border px-3 py-1 text-[12px] transition hover:border-line-strong", s.status === "done" ? "border-transparent bg-green-bg text-green" : s.status === "skipped" ? "border-line text-faint line-through" : "border-line text-body")}>
                          {s.status === "done" && <Check className="-ml-0.5 mr-1 inline size-3" aria-label={t("Done")} />}
                          {s.title} · {formatDay(s.date, locale).split(",")[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "skills" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {STAGES.map((st) => (
            <div
              key={st.key}
              className="rounded-[20px] border border-line bg-surface-2 p-3"
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                const id = e.dataTransfer.getData("text/plain");
                if (!id) return;
                setSkills((list) => list.map((s) => (s.id === id ? { ...s, stage: st.key } : s)));
                if (st.key === "mastered") {
                  bigCelebration();
                  toast("+25 XP", { description: t("Skill mastered") });
                }
                await moveSkillAction(id, st.key);
                router.refresh();
              }}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <st.icon className="size-4 text-muted" aria-hidden /> {t(st.label)}
                </span>
                <span className="text-[12px] text-faint">{skills.filter((s) => s.stage === st.key).length}</span>
              </div>
              <div className="min-h-32 space-y-2">
                {skills
                  .filter((s) => s.stage === st.key)
                  .map((s) => (
                    <div key={s.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", s.id)}>
                    <motion.div
                      layout
                      layoutId={`skill-${s.id}`}
                      className="cursor-grab break-words rounded-2xl border border-line bg-surface p-3 text-[14px] text-ink shadow-sm active:cursor-grabbing"
                    >
                      {s.title}
                      <div className="mt-2 flex gap-1">
                        {STAGES.filter((x) => x.key !== st.key).map((x) => (
                          <button
                            key={x.key}
                            onClick={async () => {
                              setSkills((list) => list.map((k) => (k.id === s.id ? { ...k, stage: x.key } : k)));
                              if (x.key === "mastered") bigCelebration();
                              await moveSkillAction(s.id, x.key);
                              router.refresh();
                            }}
                            className="rounded-full bg-wash px-2 py-0.5 text-[11px] text-muted transition hover:bg-line hover:text-ink"
                          >
                            → {t(x.label)}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "sessions" && (
        <div className="space-y-2">
          {sessions.map((s) => (
            <button key={s.id} onClick={() => setOpen({ s, g })} className="card flex w-full items-center gap-4 p-4 text-left transition hover:border-line-strong">
              <span className="w-28 shrink-0 text-[13px] text-muted">{formatDay(s.date, locale).split(",").slice(0, 2).join(",")}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate font-medium text-ink", s.status === "done" && "line-through")}>{s.title}</span>
                <span className="text-[13px] text-faint">
                  {t("Week")}{" "}{s.week} · {s.start} · {s.minutes} {t("min")}</span>
              </span>
              {s.status === "planned" && s.date >= today ? (
                <Link href={`/lesson/${s.id}`} onClick={(e) => e.stopPropagation()} aria-label={t("Start lesson")} className="grid size-9 place-items-center rounded-full bg-wash text-ink transition hover:bg-accent hover:text-on-accent">
                  <Play className="size-4 fill-current" />
                </Link>
              ) : (
                <Badge tone={s.status === "done" ? "green" : s.status === "skipped" ? "amber" : "neutral"}>{s.status === "planned" ? t("missed") : t(s.status)}</Badge>
              )}
            </button>
          ))}
        </div>
      )}

      <SessionSheet row={open} open={!!open} onOpenChange={(v) => !v && setOpen(null)} />
      <AddToCalendar open={calendarOpen} onOpenChange={setCalendarOpen} goalId={goal.id} lessons={sessions.filter((s) => s.status === "planned").length} google={google} />
    </div>
  );
}

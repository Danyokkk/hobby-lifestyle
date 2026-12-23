"use client";
import Link from "next/link";
import { CalendarClock, Play } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { Button } from "@/components/ui/button";
import { Ring } from "@/components/ui/primitives";
import { TenMinutes } from "@/components/app/ten-minutes";
import { openAssistant } from "@/components/assistant/bus";
import { plural } from "@/lib/i18n";
import { useLang, useT } from "@/lib/i18n-client";
import { timeRange, useDayName } from "@/components/app/when";

/** The landing page's black stage: the hobby's next session, and how far along it is. */
export function NextUp({ next, done, total, missed, daysLeft, color, goalId, hobby, onOpen }: { next: SessionWithGoal | null; done: number; total: number; missed: number; daysLeft: number; color: string; goalId: string; hobby: string; onOpen: (r: SessionWithGoal) => void }) {
  const t = useT();
  const lang = useLang();
  const day = useDayName();
  const pct = total ? done / total : 0;
  const left = `${daysLeft} ${plural(daysLeft, lang, ["day left", "days left"], ["день остался", "дня осталось", "дней осталось"])}`;
  return (
    <section className="stage relative isolate overflow-hidden rounded-[28px] p-6 text-white sm:p-9">
      <div aria-hidden className="absolute -right-24 -top-28 -z-10 size-[420px] rounded-full opacity-45 blur-[90px]" style={{ background: color }} />
      <div aria-hidden className="grain absolute inset-0 -z-10" />
      <div className="grid gap-x-12 gap-y-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          {next ? (
            <>
              <p className="text-[15px] text-white/75 first-letter:uppercase">
                {day(next.s.date)}, {timeRange(next.s)}
              </p>
              <h2 className="mt-2 break-words text-[clamp(28px,4vw,42px)] font-semibold leading-[1.06] tracking-[-0.04em]">{next.s.title}</h2>
              {next.s.detail && <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-white/75">{next.s.detail}</p>}
              <div className="mt-7 flex flex-wrap gap-2.5">
                <Button asChild variant="accent" size="lg">
                  <Link href={`/lesson/${next.s.id}`} data-guide="goal-next-lesson">
                    <Play className="fill-current" /> {t("Start session")}
                  </Link>
                </Button>
                <Button size="lg" onClick={() => onOpen(next)} className="bg-white/12 text-white hover:bg-white/20">
                  <CalendarClock /> {t("Steps, move or skip")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-[clamp(28px,4vw,42px)] font-semibold leading-[1.06] tracking-[-0.04em]">{total && done === total ? t("You did every session.") : t("Nothing is planned yet.")}</h2>
              <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-white/75">{t("Ask your coach to plan what comes next, or practise ten minutes now.")}</p>
              <div className="mt-7 flex flex-wrap gap-2.5">
                <Button variant="accent" size="lg" onClick={() => openAssistant(t("Plan the next two weeks of {hobby} for me", { hobby: t(hobby) }))}>
                  {t("Plan what comes next")}
                </Button>
                <TenMinutes goalId={goalId} size="lg" className="bg-white/12 text-white hover:bg-white/20" />
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-5 md:flex-col md:gap-4 md:text-center">
          <Ring value={pct} size={116} stroke={9} color={color} track="rgb(255 255 255 / 14%)">
            <span className="tabular text-[26px] font-semibold tracking-[-0.03em]">{Math.round(pct * 100)}%</span>
          </Ring>
          <p className="text-[14px] leading-relaxed text-white/75">
            {t("{done} of {total} sessions", { done, total })}
            <br />
            {left}
            {missed > 0 && (
              <>
                <br />
                <button onClick={() => openAssistant(t("Fit my missed {hobby} sessions into the next few days", { hobby: t(hobby) }))} className="tap font-medium text-white underline underline-offset-4">
                  {missed} {plural(missed, lang, ["session to catch up", "sessions to catch up"], ["занятие наверстать", "занятия наверстать", "занятий наверстать"])}
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

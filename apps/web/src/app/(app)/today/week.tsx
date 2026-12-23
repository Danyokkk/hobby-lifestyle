"use client";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { useLocale, useT } from "@/lib/i18n-client";
import { useToday } from "@/lib/today-client";
import { addDays, cn, parseIso, weekStart } from "@/lib/utils";
import { timeRange, useDayName } from "@/components/app/when";

/** The week as the landing page shows it: seven days, what is planned on each, and what is done. */
export function Week({ rows, coming, onOpen }: { rows: SessionWithGoal[]; coming: SessionWithGoal[]; onOpen: (r: SessionWithGoal) => void }) {
  const t = useT();
  const locale = useLocale();
  const today = useToday();
  const day = useDayName();
  const monday = weekStart(today);
  const done = rows.filter((r) => r.s.status === "done").length;
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <section className="panel p-5 sm:p-7" data-tour="week" aria-labelledby="week-title">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id="week-title" className="text-[20px] font-semibold tracking-[-0.03em]">
          {t("This week")}
          {rows.length > 0 && (
            <span className="ml-3 whitespace-nowrap text-[14px] font-normal tracking-normal text-muted">
              <span className="sm:hidden">{t("{n} of {total}", { n: done, total: rows.length })}</span>
              <span className="max-sm:hidden">{t("{done} of {total} done", { done, total: rows.length })}</span>
            </span>
          )}
        </h2>
        <Link href="/calendar" data-ai-id="open-planner" className="tap inline-flex items-center gap-1 whitespace-nowrap text-[14px] text-muted transition hover:text-ink">
          {t("Open plan")} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <ol className="grid grid-cols-7 gap-1.5 md:gap-2">
        {days.map((d) => {
          const list = rows.filter((r) => r.s.date === d).sort((a, b) => a.s.start.localeCompare(b.s.start));
          return (
            <li key={d} className={cn("min-w-0 rounded-[18px] p-1.5 md:min-h-[132px] md:p-2", d === today && "bg-accent-wash")}>
              <div className="flex flex-col items-center gap-0.5 md:flex-row md:justify-between md:px-1">
                <span className="text-[12px] capitalize text-muted">{parseIso(d).toLocaleDateString(locale, { weekday: "short" }).replace(".", "")}</span>
                <span className={cn("tabular text-[15px] font-semibold", d === today ? "text-accent-deep" : "text-ink")}>{parseIso(d).getDate()}</span>
              </div>
              {/* Phones: a mark for each session. From tablets up: the session itself. */}
              <div className="mt-1.5 flex h-6 items-center justify-center gap-1 md:hidden" aria-hidden>
                {list.slice(0, 2).map((r) => (
                  <Mark key={r.s.id} r={r} />
                ))}
              </div>
              <div className="mt-2 hidden space-y-1.5 md:block">
                {list.map((r) => (
                  <button
                    key={r.s.id}
                    onClick={() => onOpen(r)}
                    className="block w-full rounded-xl border-l-[3px] px-2 py-1.5 text-left transition hover:brightness-[0.97]"
                    style={{ borderColor: r.s.status === "skipped" ? "var(--line-strong)" : r.g.color, background: r.s.status === "planned" ? `color-mix(in oklab, ${r.g.color} 11%, var(--surface))` : "var(--wash)" }}
                  >
                    <span className="flex items-center gap-1 text-[12px] text-body">
                      {r.s.status === "done" ? <Check className="size-3.5 text-green" strokeWidth={2.4} aria-hidden /> : <HobbyIcon name={r.g.hobby} value={r.g.emoji} size="xs" framed={false} className="size-3.5" />}
                      <span className="tabular">{r.s.start}</span>
                    </span>
                    <span className={cn("mt-0.5 line-clamp-2 text-[13px] font-medium leading-tight", r.s.status === "planned" ? "text-ink" : "text-body", r.s.status === "skipped" && "line-through")}>{r.s.title}</span>
                    <span className="sr-only">
                      , {day(d)}, {timeRange(r.s)}
                      {r.s.status === "done" && `, ${t("Done")}`}
                    </span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      {coming.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line md:hidden" data-ai-id="up-next">
          {coming.map((r) => (
            <li key={r.s.id}>
              <button onClick={() => onOpen(r)} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
                <HobbyIcon name={r.g.hobby} value={r.g.emoji} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-ink">{r.s.title}</span>
                  <span className="block truncate text-[13px] text-muted first-letter:uppercase">
                    {day(r.s.date)}, {r.s.start}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Mark({ r }: { r: SessionWithGoal }) {
  if (r.s.status === "done")
    return (
      <span className="grid size-5 place-items-center rounded-full text-white" style={{ background: r.g.color }}>
        <Check className="size-3" strokeWidth={3} />
      </span>
    );
  return <span className={cn("size-5 rounded-full border-2", r.s.status === "skipped" && "opacity-30")} style={{ borderColor: r.g.color }} />;
}

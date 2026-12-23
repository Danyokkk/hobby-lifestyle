"use client";
import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { useLocale, useT } from "@/lib/i18n-client";
import { cn, parseIso } from "@/lib/utils";

type Week = { week: number; title: string; detail: string; done: boolean };

/** The whole plan as one path: this week is open, every other week is one line until you tap it. */
export function Path({ weeks, rows, current, color, onOpen }: { weeks: Week[]; rows: SessionWithGoal[]; current: number; color: string; onOpen: (r: SessionWithGoal) => void }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = React.useState<number | null>(current);
  return (
    <ol className="panel divide-y divide-line px-4 sm:px-7">
      {weeks.map((w) => {
        const list = rows.filter((r) => r.s.week === w.week);
        const done = list.filter((r) => r.s.status === "done").length;
        const isOpen = open === w.week;
        const isNow = w.week === current;
        return (
          <li key={w.week}>
            <button aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : w.week)} className="flex w-full items-center gap-4 py-4 text-left sm:py-5">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full border-2 text-[14px] font-semibold tabular", w.done ? "text-white" : isNow ? "text-ink" : "text-muted")} style={{ borderColor: w.done || isNow ? color : "var(--line-strong)", background: w.done ? color : undefined }}>
                {w.done ? <Check className="size-4" strokeWidth={3} aria-label={t("Done")} /> : w.week}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[17px] font-semibold leading-snug tracking-[-0.02em] text-ink">{w.title}</span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  {isNow ? <span className="font-medium text-accent-deep">{t("This week")}</span> : t("Week {n}", { n: w.week })}
                  {list.length > 0 && <>, {t("{done} of {total} done", { done, total: list.length })}</>}
                </span>
              </span>
              <ChevronDown className={cn("size-5 shrink-0 text-faint transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
            </button>
            {isOpen && (
              <div className="pb-5 sm:pl-[52px]">
                {w.detail && <p className="mb-3 max-w-2xl text-[15px] leading-relaxed text-body">{w.detail}</p>}
                <ul className="divide-y divide-line border-t border-line">
                  {list.map((r) => (
                    <li key={r.s.id}>
                      <button onClick={() => onOpen(r)} className="-mx-2 flex min-h-13 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-wash/60">
                        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", r.s.status === "skipped" && "opacity-40")} style={{ borderColor: color, background: r.s.status === "done" ? color : undefined }}>
                          {r.s.status === "done" && <Check className="size-3 text-white" strokeWidth={3.5} aria-label={t("Done")} />}
                        </span>
                        <span className={cn("min-w-0 flex-1 break-words text-[15px] text-ink", r.s.status === "skipped" && "text-faint line-through")}>{r.s.title}</span>
                        <span className="tabular shrink-0 text-right text-[13px] text-muted">
                          {parseIso(r.s.date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}
                          <span className="max-sm:hidden">, {r.s.start}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

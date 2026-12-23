"use client";
import * as React from "react";
import { motion } from "motion/react";
import { Check, Moon, Sun, Sunrise } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { cn, DAY_NAMES } from "@/lib/utils";

export type Slot = { day: number; start: string; end: string };
export const PARTS = [
  { key: "morning", label: "Morning", start: "07:00", end: "09:00", icon: Sunrise },
  { key: "midday", label: "Midday", start: "12:00", end: "14:00", icon: Sun },
  { key: "evening", label: "Evening", start: "18:30", end: "21:00", icon: Moon },
] as const;
export const EVENINGS = ["0:evening", "2:evening", "4:evening"];

/** Their saved free time as grid keys (a saved window counts for the part of the day it starts in). */
export function gridFrom(slots: Slot[]): Set<string> {
  const out = new Set<string>();
  for (const sl of slots) {
    const h = Number(sl.start.slice(0, 2));
    out.add(`${sl.day}:${h < 11 ? "morning" : h < 16 ? "midday" : "evening"}`);
  }
  return out;
}

export const slotsFrom = (free: Iterable<string>): Slot[] =>
  [...free].map((k) => {
    const [d, part] = k.split(":");
    const p = PARTS.find((x) => x.key === part)!;
    return { day: Number(d), start: p.start, end: p.end };
  });

/** Tap-to-select free time: three parts of the day across the week. */
export function FreeGrid({ free, setFree }: { free: Set<string>; setFree: React.Dispatch<React.SetStateAction<Set<string>>> }) {
  const t = useT();
  return (
    // The whole week fits the narrowest phone: a sideways-scrolling grid hid Friday to Sunday.
    <div data-guide="free-grid" data-ai-id="free-grid" className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] gap-1 sm:grid-cols-[92px_repeat(7,minmax(0,1fr))] sm:gap-2">
      <div />
      {DAY_NAMES.map((d) => (
        <div key={d} className="pb-1 text-center text-[13px] font-medium text-muted">
          {t(d)}
        </div>
      ))}
      {PARTS.map((p) => (
        <React.Fragment key={p.key}>
          <div className="flex items-center gap-2 pr-1.5 text-left text-[13px] text-body sm:text-[15px]">
            <p.icon className="hidden size-4 text-muted sm:block" aria-hidden />
            {t(p.label)}
          </div>
          {DAY_NAMES.map((_, d) => {
            const k = `${d}:${p.key}`;
            const on = free.has(k);
            return (
              <motion.button
                key={k}
                type="button"
                whileTap={{ scale: 0.92 }}
                aria-pressed={on}
                onClick={() =>
                  setFree((s) => {
                    const n = new Set(s);
                    if (!n.delete(k)) n.add(k);
                    return n;
                  })
                }
                className={cn("grid h-12 place-items-center rounded-xl border transition-colors sm:h-14 sm:rounded-2xl", on ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-surface hover:border-ink")}
                aria-label={`${t(DAY_NAMES[d]!)} ${t(p.label)} ${p.start}–${p.end}`}
              >
                {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
              </motion.button>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

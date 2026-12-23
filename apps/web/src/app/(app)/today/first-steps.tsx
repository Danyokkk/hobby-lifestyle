"use client";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { useStoredList } from "@/lib/hooks";
import { useT } from "@/lib/i18n-client";
import { cn } from "@/lib/utils";

/** The first days: three things worth doing once. Each one ticks itself; the list leaves when they are done. */
export function FirstSteps({ practised, calendar, habit, goalId, sessionId }: { practised: boolean; calendar: boolean; /** Their first small habit; done once it has a tick. */ habit: { title: string; done: boolean } | null; goalId: string; sessionId?: string }) {
  const t = useT();
  const [seen, setSeen] = useStoredList("hl.first");
  const steps = [
    { key: "session", done: practised, title: t("Do your first session"), text: t("Ten minutes is enough, and it does not have to be today."), href: sessionId ? `/lesson/${sessionId}?quick=10` : "/lesson/next" },
    { key: "calendar", done: calendar || seen.includes("calendar"), title: t("Put your plan in your calendar"), text: t("Google, Apple or Outlook, with a reminder before each session."), href: `/goals/${goalId}?calendar=open` },
    habit
      ? { key: "habit", done: habit.done, title: t("Tick a small habit"), text: t("“{habit}” on a day without a session. That keeps it alive.", { habit: habit.title }), href: "/habits" }
      : { key: "habit", done: false, title: t("Add a small habit"), text: t("Two minutes a day keeps a hobby alive between sessions."), href: "/habits" },
  ];
  if (seen.includes("hidden") || steps.every((s) => s.done)) return null;
  return (
    <section aria-labelledby="first-title" data-tour="first-steps">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 id="first-title" className="text-[20px] font-semibold tracking-[-0.03em]">
          {t("Your first days")}
        </h2>
        <button onClick={() => setSeen([...seen, "hidden"])} className="tap text-[14px] text-muted transition hover:text-ink">
          {t("Hide")}
        </button>
      </div>
      <ol className="card divide-y divide-line px-2">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Link href={s.href} onClick={() => s.key === "calendar" && !seen.includes("calendar") && setSeen([...seen, "calendar"])} className="group flex min-h-16 items-center gap-3.5 px-3 py-3">
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold", s.done ? "bg-green-bg text-green" : "bg-wash text-ink")}>{s.done ? <Check className="size-4" strokeWidth={2.4} aria-label={t("Done")} /> : i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[15px] font-medium", s.done ? "text-muted" : "text-ink")}>{s.title}</span>
                {!s.done && <span className="block text-[13px] leading-snug text-muted">{s.text}</span>}
              </span>
              {!s.done && <ArrowRight className="size-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, CornerDownLeft, Plus, Timer } from "lucide-react";
import { toast } from "sonner";
import { applyCoachOpsAction, quickAddSessionAction } from "@/app/actions";
import { useLocale, useT } from "@/lib/i18n-client";
import { addDays, cn, parseIso } from "@/lib/utils";
import { parseQuickAdd, type QuickToken } from "@/lib/quick-add";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { useToday } from "@/lib/today-client";

const TONE: Record<QuickToken["kind"], string> = {
  date: "bg-blue-500/15 text-transparent",
  time: "bg-blue-500/15 text-transparent",
  duration: "bg-violet-500/15 text-transparent",
  goal: "bg-accent/20 text-transparent",
};

/**
 * Add a practice in one line, the way you would say it: "Guitar tomorrow 7pm 30 min scales".
 * Recognised parts light up as you type; Enter adds it (and Google Calendar follows).
 */
export function QuickAdd({
  goals,
  defaultMinutes,
  onAdded,
}: {
  goals: { id: string; hobby: string; emoji: string }[];
  defaultMinutes: number;
  onAdded?: (date: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [pick, setPick] = React.useState(goals[0]?.id ?? "");
  const input = React.useRef<HTMLInputElement>(null);
  const mirror = React.useRef<HTMLDivElement>(null);

  const today = useToday();
  const parsed = parseQuickAdd(text, { today, goals: goals.map((g) => ({ id: g.id, hobby: g.hobby, label: t(g.hobby) })) });
  const goal = goals.find((g) => g.id === (parsed.goalId ?? pick)) ?? goals[0];
  // No time typed: it goes into your free time (the server picks the first free one).
  const start = parsed.start;
  const nowHm = new Date().toTimeString().slice(0, 5);
  const date = parsed.date ?? (!start || start > nowHm ? today : addDays(today, 1));
  const minutes = parsed.minutes ?? defaultMinutes;
  const title = parsed.title || (goal ? `${t(goal.hobby)}: ${t("practice")}` : "");
  const dayLabel = date === today ? t("Today") : date === addDays(today, 1) ? t("Tomorrow") : parseIso(date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  const submit = async () => {
    if (!goal || !text.trim() || busy) return;
    setBusy(true);
    const r = await quickAddSessionAction({ goalId: goal.id, date: parsed.date ?? (start ? date : undefined), start: start ?? undefined, minutes, title: title.slice(0, 120) }).catch(() => null);
    setBusy(false);
    if (!r) return void toast.error(t("Could not add it. Try again."));
    const when = `${r.date === today ? t("Today") : r.date === addDays(today, 1) ? t("Tomorrow") : parseIso(r.date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}, ${r.start}`;
    toast(t("Added: {title}", { title }), {
      description: r.moved ? (start ? t("{time} was taken, so {when}.", { time: start, when }) : t("That day is full, so {when}.", { when })) : `${t(goal.hobby)} · ${when} · ${minutes} ${t("min")}`,
      action: {
        label: t("Undo"),
        onClick: () => void applyCoachOpsAction([{ op: "delete", id: r.id, title }]).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))),
      },
    });
    setText("");
    onAdded?.(r.date);
    router.refresh();
  };

  // The highlight layer under the input: same text, transparent, with coloured backgrounds on recognised parts.
  const pieces: { text: string; kind?: QuickToken["kind"] }[] = [];
  let at = 0;
  for (const tk of parsed.tokens) {
    if (tk.start > at) pieces.push({ text: text.slice(at, tk.start) });
    pieces.push({ text: text.slice(tk.start, tk.end), kind: tk.kind });
    at = tk.end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at) });

  if (!goals.length) return null;
  return (
    <div className="field-ring rounded-2xl border border-line bg-surface-2 transition focus-within:border-line-strong focus-within:bg-surface" data-guide="quick-add">
      <div className="flex items-center gap-2 px-3">
        <Plus className="size-4 shrink-0 text-faint" />
        <div className="relative min-w-0 flex-1">
          <div ref={mirror} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre py-2.5 text-[14px] text-transparent">
            {pieces.map((p, i) => (
              <span key={i} className={cn(p.kind && cn("rounded-md", TONE[p.kind]))}>
                {p.text}
              </span>
            ))}
          </div>
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onScroll={(e) => mirror.current && (mirror.current.scrollLeft = e.currentTarget.scrollLeft)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
              if (e.key === "Escape") setText("");
            }}
            placeholder={t("Add a practice: “{example}”", { example: t("Guitar tomorrow 7pm 30 min scales") })}
            aria-label={t("Add a practice")}
            className="relative h-10 w-full bg-transparent py-2.5 text-[14px] text-ink outline-none placeholder:text-faint"
          />
        </div>
        {text.trim() && (
          <button onClick={() => void submit()} disabled={busy} className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition disabled:opacity-50" aria-label={t("Add")}>
            <CornerDownLeft className="size-3.5" />
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {text.trim() && goal && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-2 text-[12px]">
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", parsed.date || parsed.start ? "bg-blue-500/15 text-blue-600 dark:text-blue-300" : "bg-wash text-muted")}>
                <CalendarClock className="size-3" /> {start ? `${dayLabel}, ${start}` : parsed.date ? `${dayLabel}, ${t("in your free time")}` : t("Next free time")}
              </span>
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", parsed.minutes ? "bg-violet-500/15 text-violet-600 dark:text-violet-300" : "bg-wash text-muted")}>
                <Timer className="size-3" /> {minutes} {t("min")}
              </span>
              {parsed.goalId ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-accent-deep">
                  <HobbyIcon name={goal.hobby} value={goal.emoji} size="xs" framed={false} className="size-3" /> {t(goal.hobby)}
                </span>
              ) : (
                <select value={goal.id} onChange={(e) => setPick(e.target.value)} className="rounded-full bg-wash px-2 py-0.5 text-ink outline-none" aria-label={t("Goal")}>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {t(g.hobby)}
                    </option>
                  ))}
                </select>
              )}
              <span className="min-w-0 truncate text-muted">“{title}”</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

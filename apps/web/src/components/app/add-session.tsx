"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { applyCoachOpsAction, quickAddSessionAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { Input, Label, Sheet } from "@/components/ui/primitives";
import { useLocale, useT } from "@/lib/i18n-client";
import { parseQuickAdd } from "@/lib/quick-add";
import { useToday } from "@/lib/today-client";
import { addDays, cn, parseIso } from "@/lib/utils";

const LENGTHS = [10, 20, 30, 45, 60];

/**
 * One more session. The first field understands a whole sentence ("scales tomorrow 7pm 30 min") and fills in the
 * rest while you type; everything below it can also be picked by hand. No time chosen: your next free time.
 */
export function AddSession({ open, onOpenChange, goals, defaultMinutes, day, onAdded }: { open: boolean; onOpenChange: (v: boolean) => void; goals: { id: string; hobby: string; emoji: string }[]; defaultMinutes: number; day?: string; onAdded?: (date: string) => void }) {
  const t = useT();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} side="center" title={t("Add a session")}>
      <Form goals={goals} defaultMinutes={defaultMinutes} day={day} onDone={(date) => { onOpenChange(false); if (date) onAdded?.(date); }} />
    </Sheet>
  );
}

function Form({ goals, defaultMinutes, day, onDone }: { goals: { id: string; hobby: string; emoji: string }[]; defaultMinutes: number; day?: string; onDone: (date: string | null) => void }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const today = useToday();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // Picked by hand; wins over what the sentence says.
  const [own, setOwn] = React.useState<{ goalId?: string; date?: string; start?: string; minutes?: number }>({});

  const parsed = parseQuickAdd(text, { today, goals: goals.map((g) => ({ id: g.id, hobby: g.hobby, label: t(g.hobby) })) });
  const goal = goals.find((g) => g.id === (own.goalId ?? parsed.goalId)) ?? goals[0];
  const date = own.date ?? parsed.date ?? (day && day >= today ? day : "");
  const start = own.start ?? parsed.start ?? "";
  const minutes = own.minutes ?? parsed.minutes ?? defaultMinutes;
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);
  const title = parsed.title || (goal ? `${t(goal.hobby)}: ${t("practice")}` : "");
  const dayWord = (d: string) => (d === today ? t("Today") : d === addDays(today, 1) ? t("Tomorrow") : parseIso(d).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" }));

  const submit = async () => {
    if (!goal || busy) return;
    setBusy(true);
    // A time without a day: today if it is still ahead, otherwise tomorrow.
    const at = date || (start ? (start > new Date().toTimeString().slice(0, 5) ? today : addDays(today, 1)) : undefined);
    const r = await quickAddSessionAction({ goalId: goal.id, date: at, start: start || undefined, minutes, title: title.slice(0, 120) }).catch(() => null);
    setBusy(false);
    if (!r) return void toast.error(t("Could not add it. Try again."));
    const when = `${dayWord(r.date)}, ${r.start}`;
    toast(t("Added: {title}", { title }), {
      description: r.moved ? (start ? t("{time} was taken, so {when}.", { time: start, when }) : t("That day is full, so {when}.", { when })) : `${when}, ${minutes} ${t("min")}`,
      action: {
        label: t("Undo"),
        onClick: () => void applyCoachOpsAction([{ op: "delete", id: r.id, title }]).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))),
      },
    });
    onDone(r.date);
    router.refresh();
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div>
        <Label htmlFor="add-what">{t("What will you practise?")}</Label>
        <Input id="add-what" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Scales tomorrow at 19:00 for 30 min")} data-guide="quick-add" autoComplete="off" />
        <p className="mt-1.5 text-[13px] text-muted">{t("Write it in one line, or pick below. Both work.")}</p>
      </div>

      {goals.length > 1 && (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink">{t("Hobby")}</legend>
          <div className="flex flex-wrap gap-2">
            {goals.map((g) => (
              <Choice key={g.id} on={g.id === goal?.id} onClick={() => setOwn((o) => ({ ...o, goalId: g.id }))}>
                <HobbyIcon name={g.hobby} value={g.emoji} size="xs" framed={false} className="size-4" /> {t(g.hobby)}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <Label htmlFor="add-day">{t("Day")}</Label>
          <Input id="add-day" type="date" min={today} value={date} onChange={(e) => setOwn((o) => ({ ...o, date: e.target.value }))} className="min-w-0 px-3" />
        </div>
        <div className="min-w-0">
          <Label htmlFor="add-time">{t("Time")}</Label>
          <Input id="add-time" type="time" value={start} onChange={(e) => setOwn((o) => ({ ...o, start: e.target.value }))} className="min-w-0 px-3" />
        </div>
        {!start && <p className="col-span-2 -mt-1 text-[13px] text-muted">{date ? t("No time picked: it goes into your free time that day.") : t("Nothing picked: it goes into your next free time.")}</p>}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-ink">{t("Minutes")}</legend>
        <div className="flex flex-wrap gap-2">
          {lengths.map((n) => (
            <Choice key={n} on={n === minutes} onClick={() => setOwn((o) => ({ ...o, minutes: n }))}>
              {n}
            </Choice>
          ))}
        </div>
      </fieldset>

      <Button type="submit" size="lg" variant="accent" className="w-full" loading={busy}>
        {t("Add session")}
      </Button>
    </form>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("inline-flex h-10 min-w-12 items-center justify-center gap-2 rounded-full border px-4 text-[14px] font-medium transition", on ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-surface text-body hover:border-line-heavy hover:text-ink")}>
      {children}
    </button>
  );
}

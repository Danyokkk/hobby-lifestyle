"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import type { HabitWithDays } from "@/server/data";
import { createHabitAction, deleteHabitAction, toggleHabitAction } from "@/app/actions";
import { PageHeader } from "@/components/app/page";
import { CheckBurst, FlameIcon } from "@/components/ui/animated-icon";
import { Button } from "@/components/ui/button";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Input, Label, Sheet } from "@/components/ui/primitives";
import { burst, originOf, rewardToast } from "@/lib/celebrate";
import { useSynced } from "@/lib/hooks";
import { useLocale, useT } from "@/lib/i18n-client";
import { HABIT_ICONS, type IconKey } from "@/lib/icons";
import { tinyHabits } from "@/lib/tiny-habits";
import { useToday } from "@/lib/today-client";
import { addDays, cn, parseIso, weekStart } from "@/lib/utils";
import { streakOf } from "./streak";

/** Names for the habit icons (screen readers and tooltips). */
const ICON_LABEL: Partial<Record<IconKey, string>> = { check: "Any habit", guitar: "Music", running: "Running", drawing: "Drawing", reading: "Reading", yoga: "Stretching" };

export function HabitsView({ habits, hobbies = [] }: { habits: HabitWithDays[]; hobbies?: string[] }) {
  const t = useT();
  const router = useRouter();
  const [writing, setWriting] = React.useState(false);
  const [doomed, setDoomed] = React.useState<HabitWithDays | null>(null);
  const ideas = tinyHabits(hobbies, habits.map((h) => h.title))
    .map((x) => ({ ...x, title: t(x.title) }))
    .filter((x) => !habits.some((h) => h.title === x.title))
    .slice(0, habits.length ? 3 : 5);
  // One tap adds a tiny habit (every day); Undo takes it back.
  const addIdea = async (idea: { title: string; icon: IconKey }) => {
    const h = await createHabitAction({ title: idea.title, emoji: idea.icon, perWeek: 7 }).catch(() => null);
    if (!h) return void toast.error(t("That did not work. Try again."));
    router.refresh();
    toast(t("Added: {title}", { title: idea.title }), { action: { label: t("Undo"), onClick: () => void deleteHabitAction(h.id).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))) } });
  };

  return (
    <div>
      <PageHeader title={t("Small habits")} subtitle={t("Two to five minutes a day, between your sessions. That is what keeps a hobby alive in a busy week.")} />

      {habits.length > 0 && (
        <ul data-tour="habit-list" className="panel divide-y divide-line px-4 sm:px-7">
          {habits.map((h) => (
            <HabitRow key={h.id} h={h} onDelete={() => setDoomed(h)} />
          ))}
        </ul>
      )}

      <section data-tour="habit-form" className={cn(habits.length ? "mt-9" : "panel p-5 sm:p-7")}>
        <h2 className="text-[20px] font-semibold tracking-[-0.03em]">{habits.length ? t("Add another") : t("Pick your first one")}</h2>
        <div className="mt-4 flex flex-wrap gap-2" data-ai-id="habit-ideas">
          {ideas.map((idea) => (
            <button key={idea.title} type="button" onClick={() => void addIdea(idea)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-2 text-left text-[14px] text-ink transition hover:border-line-heavy hover:bg-surface-2">
              <HobbyIcon value={idea.icon} size="xs" framed={false} className="size-4 text-muted" />
              {idea.title}
            </button>
          ))}
          <Button variant="soft" size="md" className="h-11" onClick={() => setWriting(true)} data-ai-id="habit-own">
            <Plus /> {t("Write my own")}
          </Button>
        </div>
      </section>

      <Sheet open={writing} onOpenChange={setWriting} side="center" title={t("Your own small habit")}>
        <OwnHabit onDone={() => setWriting(false)} />
      </Sheet>
      <Sheet open={!!doomed} onOpenChange={(v) => !v && setDoomed(null)} side="center" title={t("Delete this habit?")}>
        <p className="text-[15px] leading-relaxed text-body">{t("“{title}” and all its ticks are gone for good.", { title: doomed?.title ?? "" })}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setDoomed(null)}>
            {t("Keep it")}
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              const h = doomed;
              setDoomed(null);
              if (!h) return;
              await deleteHabitAction(h.id).then(() => router.refresh(), () => toast.error(t("That did not work. Try again.")));
            }}
          >
            {t("Delete for good")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function OwnHabit({ onDone }: { onDone: () => void }) {
  const t = useT();
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [icon, setIcon] = React.useState<IconKey>("check");
  const [perWeek, setPerWeek] = React.useState(7);
  const [saving, setSaving] = React.useState(false);
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() || saving) return;
        setSaving(true);
        try {
          await createHabitAction({ title: title.trim(), emoji: icon, perWeek });
          router.refresh();
          onDone();
        } catch {
          toast.error(t("That did not work. Try again."));
          setSaving(false);
        }
      }}
    >
      <div>
        <Label htmlFor="habit-title">{t("What will you do?")}</Label>
        <Input id="habit-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("5 minutes of scales")} maxLength={80} autoComplete="off" />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-ink">{t("How often?")}</legend>
        <div className="flex flex-wrap gap-2">
          {[7, 5, 3, 2, 1].map((n) => (
            <button key={n} type="button" aria-pressed={perWeek === n} onClick={() => setPerWeek(n)} className={cn("h-10 rounded-full border px-4 text-[14px] font-medium transition", perWeek === n ? "border-ink bg-ink text-on-ink" : "border-line-strong text-body hover:text-ink")}>
              {n === 7 ? t("Every day") : t("{n}× a week", { n })}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-ink">{t("Icon")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {HABIT_ICONS.slice(0, 6).map((key) => (
            <button key={key} type="button" aria-pressed={icon === key} aria-label={t(ICON_LABEL[key] ?? key)} onClick={() => setIcon(key)} className={cn("grid size-11 place-items-center rounded-2xl border transition", icon === key ? "border-ink bg-ink text-on-ink" : "border-line text-muted hover:text-ink")}>
              <HobbyIcon value={key} size="sm" framed={false} />
            </button>
          ))}
        </div>
      </fieldset>
      <Button type="submit" size="lg" variant="accent" className="w-full" loading={saving} disabled={!title.trim()}>
        {t("Add habit")}
      </Button>
    </form>
  );
}

/** One habit: this week's seven days to tick, and how many days in a row. */
function HabitRow({ h, onDelete }: { h: HabitWithDays; onDelete: () => void }) {
  const t = useT();
  const router = useRouter();
  const locale = useLocale();
  const today = useToday();
  const monday = weekStart(today);
  const fromServer = React.useMemo(() => new Set(h.days), [h.days]);
  const [days, setDays] = useSynced(fromServer);
  const streak = streakOf(days, today);
  const week = Array.from({ length: 7 }, (_, d) => addDays(monday, d));
  const put = (date: string, on: boolean) =>
    setDays((s) => {
      const n = new Set(s);
      if (on) n.add(date);
      else n.delete(date);
      return n;
    });
  const toggle = async (date: string, el: Element | null) => {
    const on = !days.has(date);
    put(date, on);
    if (on) burst(originOf(el), 0.5);
    try {
      const r = await toggleHabitAction(h.id, date);
      if (r?.reward) rewardToast(t, r.reward, h.title);
      router.refresh();
    } catch {
      put(date, !on);
      toast.error(t("That did not work. Try again."));
    }
  };
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_auto_64px_auto] md:gap-x-8">
      <div className="flex min-w-0 items-center gap-3.5">
        <HobbyIcon value={h.emoji} name={h.title} size="sm" />
        <div className="min-w-0">
          <h2 className="break-words text-[16px] font-medium leading-snug text-ink">{h.title}</h2>
          <p className="text-[13px] text-muted">
            {h.perWeek === 7 ? t("Every day") : t("{n}× a week", { n: h.perWeek })}
            {h.perWeek < 7 && <>, {t("{done} of {total} done", { done: week.filter((d) => days.has(d)).length, total: h.perWeek })}</>}
          </p>
        </div>
      </div>
      <div className="order-last col-span-2 flex justify-between gap-1 md:order-none md:col-span-1 md:gap-2">
        {week.map((date) => (
          <button key={date} disabled={date > today} aria-pressed={days.has(date)} onClick={(e) => void toggle(date, e.currentTarget)} className="flex min-w-9 flex-col items-center gap-1 rounded-xl py-1 disabled:opacity-35">
            <span className="sr-only">{parseIso(date).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}</span>
            <span aria-hidden className={cn("text-[12px]", date === today ? "font-semibold text-ink" : "text-muted")}>{parseIso(date).toLocaleDateString(locale, { weekday: "short" }).replace(".", "").slice(0, 2)}</span>
            <CheckBurst checked={days.has(date)} color={h.color} size={28} />
          </button>
        ))}
      </div>
      <span className="hidden items-center gap-1 text-[15px] font-semibold tabular text-ink md:inline-flex" title={t("Days in a row")}>
        <FlameIcon lit={days.has(today)} size={22} /> {streak}
      </span>
      <Menu label={t("More: {title}", { title: h.title })}>
        <MenuItem icon={Trash2} danger onSelect={onDelete}>
          {t("Delete")}
        </MenuItem>
      </Menu>
    </li>
  );
}

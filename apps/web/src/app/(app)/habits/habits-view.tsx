"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Flame, Plus, Trash2 } from "lucide-react";
import type { HabitWithDays } from "@/server/data";
import { createHabitAction, deleteHabitAction, toggleHabitAction } from "@/app/actions";
import { PageHeader } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Empty, Input } from "@/components/ui/primitives";
import { CheckBurst, FlameIcon } from "@/components/ui/animated-icon";
import { burst, originOf, rewardToast } from "@/lib/celebrate";
import { addDays, cn, DAY_NAMES, weekStart } from "@/lib/utils";
import { streakOf } from "./streak";
import { useSynced } from "@/lib/hooks";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { HABIT_ICONS, type IconKey } from "@/lib/icons";
import { useToday } from "@/lib/today-client";
import { tinyHabits } from "@/lib/tiny-habits";


/** Names for the habit icons (screen readers and tooltips). */
const ICON_LABEL: Partial<Record<IconKey, string>> = { check: "Any habit", guitar: "Music", running: "Running", drawing: "Drawing", reading: "Reading", yoga: "Stretching" };

export function HabitsView({ habits, hobbies = [] }: { habits: HabitWithDays[]; hobbies?: string[] }) {
  const t = useT();
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [emoji, setEmoji] = React.useState<IconKey>("check");
  const [perWeek, setPerWeek] = React.useState(7);
  const [adding, setAdding] = React.useState(false);
  const today = useToday();
  const monday = weekStart(today);
  const ideas = tinyHabits(hobbies, habits.map((h) => h.title)).map((x) => ({ ...x, title: t(x.title) })).filter((x) => !habits.some((h) => h.title === x.title)).slice(0, 3);
  // One tap adds a tiny habit (every day); Undo takes it back.
  const addIdea = async (idea: { title: string; icon: IconKey }) => {
    const h = await createHabitAction({ title: idea.title, emoji: idea.icon, perWeek: 7 }).catch(() => null);
    if (!h) return void toast.error(t("That did not work. Try again."));
    router.refresh();
    toast(t("Added: {title}", { title: idea.title }), { action: { label: t("Undo"), onClick: () => void deleteHabitAction(h.id).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))) } });
  };

  return (
    <div>
      <PageHeader eyebrow={t("Habits")} title={t("Small things, every day")} subtitle={t("Tiny habits keep your hobby alive between sessions. Each tick is +10 XP and keeps your streak burning.")} />

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          setAdding(true);
          try {
            await createHabitAction({ title: title.trim(), emoji, perWeek });
            setTitle("");
            router.refresh();
          } catch {
            toast.error(t("That did not work. Try again."));
          } finally {
            setAdding(false);
          }
        }}
        data-tour="habit-form" className="card mb-6 flex flex-wrap items-center gap-3 p-3"
      >
        <div className="flex gap-1">
          {HABIT_ICONS.slice(0, 6).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setEmoji(key)}
              aria-pressed={emoji === key}
              aria-label={t(ICON_LABEL[key] ?? key)}
              className={cn("grid size-9 place-items-center rounded-xl border transition", emoji === key ? "border-ink bg-ink text-on-ink" : "border-transparent text-muted hover:border-line hover:text-ink")}
            >
              <HobbyIcon value={key} size="sm" framed={false} />
            </button>
          ))}
        </div>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("New habit, e.g. 5 minutes of scales")} className="h-10 min-w-48 flex-1" />
        <select aria-label={t("Times per week")} value={perWeek} onChange={(e) => setPerWeek(Number(e.target.value))} className="h-10 rounded-full border border-line-strong bg-surface px-3 text-[14px] text-ink">
          {[7, 6, 5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n === 7 ? t("Every day") : t("{n}× a week", { n })}
            </option>
          ))}
        </select>
        <Button type="submit" loading={adding} disabled={!title.trim()}>
          <Plus /> {t("Add")}</Button>
        {ideas.length > 0 && (
          <div className="flex w-full flex-wrap items-center gap-2 border-t border-line pt-3" data-ai-id="habit-ideas">
            <span className="text-[13px] text-muted">{t("Tiny ideas:")}</span>
            {ideas.map((idea) => (
              <button
                key={idea.title}
                type="button"
                onClick={() => void addIdea(idea)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[13px] text-ink transition hover:bg-wash"
              >
                <HobbyIcon value={idea.icon} size="xs" framed={false} className="size-3.5" />
                {idea.title}
                <Plus className="size-3.5 text-faint" aria-hidden />
              </button>
            ))}
          </div>
        )}
      </form>

      {habits.length ? (
        <div data-tour="habit-list" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <AnimatePresence>
            {habits.map((h, i) => (
              <HabitCard key={h.id} h={h} i={i} monday={monday} today={today} onChange={() => router.refresh()} />
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <Empty icon={<Flame />} title={t("No habits yet. Add one above: the smaller, the better.")} />
      )}
    </div>
  );
}

function HabitCard({ h, i, monday, today, onChange }: { h: HabitWithDays; i: number; monday: string; today: string; onChange: () => void }) {
  const t = useT();
  const fromServer = React.useMemo(() => new Set(h.days), [h.days]);
  const [days, setDays] = useSynced(fromServer);
  const streak = streakOf(days, today);
  const weekDone = Array.from({ length: 7 }, (_, d) => addDays(monday, d)).filter((d) => days.has(d)).length;
  const cells = Array.from({ length: 140 }, (_, k) => addDays(today, -(139 - k)));

  const toggle = async (date: string, el: Element | null) => {
    const on = !days.has(date);
    setDays((s) => {
      const n = new Set(s);
      if (on) n.add(date);
      else n.delete(date);
      return n;
    });
    if (on) burst(originOf(el), 0.5);
    try {
      const r = await toggleHabitAction(h.id, date);
      if (r?.reward) rewardToast(r.reward, h.title);
      onChange();
    } catch {
      setDays((s) => {
        const n = new Set(s);
        if (on) n.delete(date);
        else n.add(date);
        return n;
      });
      toast.error(t("That did not work. Try again."));
    }
  };

  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ delay: i * 0.04 }} className="card p-5">
      <div className="flex items-start gap-3">
        <HobbyIcon value={h.emoji} name={h.title} size="md" />
        <div className="min-w-0 flex-1">
          <div className="break-words font-semibold text-ink">{h.title}</div>
          <div className="text-[13px] text-muted">
            {h.perWeek === 7 ? t("Every day") : t("{n}× a week", { n: h.perWeek })} · {weekDone}/{h.perWeek} {t("this week")}</div>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-wash px-2.5 py-1 text-[13px] font-semibold text-ink">
          <FlameIcon lit={days.has(today)} size={20} /> {streak}
        </div>
        <button onClick={async () => { try { await deleteHabitAction(h.id); onChange(); } catch { toast.error(t("That did not work. Try again.")); } }} className="grid size-8 place-items-center rounded-full text-faint transition hover:bg-wash hover:text-red" aria-label={t("Delete habit")}>
          <Trash2 className="size-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, d) => {
          const date = addDays(monday, d);
          const future = date > today;
          return (
            <button key={date} disabled={future} aria-pressed={days.has(date)} onClick={(e) => toggle(date, e.currentTarget)} className="flex flex-col items-center gap-1.5 disabled:opacity-30">
              <CheckBurst checked={days.has(date)} color={h.color} size={30} />
              <span className={cn("text-[11px]", date === today ? "font-semibold text-ink" : "text-faint")}>{t(DAY_NAMES[d]!)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 grid grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto no-scrollbar">
        {cells.map((d, k) => (
          <motion.span
            key={d}
            title={d}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 + k * 0.002 }}
            className="size-[11px] rounded-[3px]"
            style={{ background: days.has(d) ? h.color : "var(--wash)" }}
          />
        ))}
      </div>
    </motion.div>
  );
}

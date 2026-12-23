"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X } from "lucide-react";
import type { CoachNote, SessionWithGoal } from "@/server/data";
import { reopenSessionAction, skipSessionAction } from "@/app/actions";
import { openAssistant } from "@/components/assistant/bus";
import { Button } from "@/components/ui/button";
import { useStoredList } from "@/lib/hooks";
import { useLocale, useT } from "@/lib/i18n-client";
import { useDayName } from "@/components/app/when";
import { useSave } from "@/lib/use-save";

/** A missed session already moved itself: say where it went, calmly, with a way to change or drop it. */
export function MovedNotice({ rows, onOpen }: { rows: SessionWithGoal[]; onOpen: (r: SessionWithGoal) => void }) {
  const t = useT();
  const day = useDayName();
  const router = useRouter();
  const save = useSave();
  const [hidden, setHidden] = useStoredList("hl.moved.seen");
  const key = (r: SessionWithGoal) => `${r.s.id}:${r.s.date}`;
  const r = rows.find((x) => !hidden.includes(key(x)));
  if (!r) return null;
  const hide = () => setHidden([...hidden, key(r)]);
  return (
    <div data-ai-id="moved-notice" className="card mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pl-5 pr-3">
      <p className="min-w-0 flex-1 basis-60 text-[14px] leading-snug text-body">{t("You missed {title}, no harm done. It moved to {day} at {time}.", { title: r.s.title, day: day(r.s.date), time: r.s.start })}</p>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="sm" variant="soft" onClick={() => onOpen(r)}>
          {t("Change")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            if (!(await save(() => skipSessionAction(r.s.id)))) return;
            hide();
            toast(t("Skipped. The rest of your plan stays the same."), {
              action: { label: t("Undo"), onClick: () => void reopenSessionAction(r.s.id).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))) },
            });
            router.refresh();
          }}
        >
          {t("Skip it")}
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label={t("Close")} onClick={hide}>
          <X />
        </Button>
      </div>
    </div>
  );
}

/** One thing from the coach, only when there is something to do about it. */
export function CoachLine({ note }: { note: CoachNote }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const vars: Record<string, string | number> = { ...note.vars };
  if (note.hobbyVar && typeof vars[note.hobbyVar] === "string") vars[note.hobbyVar] = t(String(vars[note.hobbyVar]));
  if (note.weekday !== undefined) vars.day = new Date(2024, 0, 1 + note.weekday).toLocaleDateString(locale, { weekday: "long" });
  const act = note.action;
  return (
    <section aria-labelledby="coach-title">
      <h2 id="coach-title" className="mb-3 text-[20px] font-semibold tracking-[-0.03em]">
        {t("From your coach")}
      </h2>
      <div className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-5">
        <p className="min-w-0 flex-1 basis-52 text-[15px] leading-relaxed text-body">{t(note.text, vars)}</p>
        {act && (
          <Button size="md" variant="soft" onClick={() => (act.href ? router.push(act.href) : act.ask ? openAssistant(t(act.ask, vars)) : undefined)}>
            {t(act.label)}
          </Button>
        )}
      </div>
    </section>
  );
}

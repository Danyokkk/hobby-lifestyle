"use client";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { toast } from "sonner";
import { CalendarClock, Check, ExternalLink, Play, RotateCcw, SkipForward, Trash2 } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import {
  completeSessionAction,
  deleteSessionAction,
  reopenSessionAction,
  rescheduleSessionAction,
  saveNoteAction,
  skipSessionAction,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label, Sheet, Textarea } from "@/components/ui/primitives";
import { burst, rewardToast } from "@/lib/celebrate";
import { minutesLabel, minutesToTime, parseIso, resourceMeta, timeToMinutes } from "@/lib/utils";
import { overlapsAny } from "@/lib/slots";
import { VoiceButton } from "@/components/voice/voice-button";

export function formatDay(date: string, locale?: string) {
  return parseIso(date).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}

export function SessionSheet({
  row,
  open,
  onOpenChange,
  others = [],
}: {
  row: SessionWithGoal | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Other sessions nearby, so moving this one warns about an overlap before saving. */
  others?: SessionWithGoal[];
}) {
  const t = useT();
  const locale = useLocale();
  const lang = useLang();
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [date, setDate] = React.useState("");
  const [start, setStart] = React.useState("");
  const [note, setNote] = React.useState("");
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  // A different session (or fresh data for it) resets the form.
  const [shown, setShown] = React.useState<SessionWithGoal | null>(null);
  if (row !== shown) {
    setShown(row);
    if (row) {
      setDate(row.s.date);
      setStart(row.s.start);
      setNote(row.s.note);
      setConfirmDelete(false);
    }
  }

  if (!row) return null;
  const s = row.s;
  const end = minutesToTime(timeToMinutes(s.start) + s.minutes);
  const validTime = /^\d{2}:\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const clash = validTime
    ? others.find((o) => o.s.id !== s.id && o.s.status !== "skipped" && overlapsAny(date, start, s.minutes, [{ date: o.s.date, start: o.s.start, minutes: o.s.minutes }]))
    : undefined;
  const act = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try {
      await fn();
      after?.();
      router.refresh();
    } catch {
      toast.error(t("That did not work. Try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={s.title} description={`${t(row.g.hobby)}, ${t("week {n}", { n: s.week })}`}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">
            <CalendarClock /> {formatDay(s.date, locale)}, {s.start}–{end}
          </Badge>
          <Badge tone="neutral">{minutesLabel(s.minutes, lang)}</Badge>
          {s.status === "done" && <Badge tone="green">{t("Done")}</Badge>}
          {s.status === "skipped" && <Badge tone="amber">{t("Skipped")}</Badge>}
          {s.gcalEventId && <Badge tone="accent">{t("In Google Calendar")}</Badge>}
        </div>

        {s.detail && <p className="break-words text-[15px] text-body">{s.detail}</p>}

        <div className="flex flex-wrap gap-2">
          {s.status !== "done" ? (
            <>
              <Button asChild variant="accent" size="lg">
                <Link href={`/lesson/${s.id}`}>
                  <Play className="fill-current" /> {t("Start session")}</Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                loading={busy === "done"}
                onClick={(e) => {
                  const el = e.currentTarget;
                  void act("done", async () => {
                    const r = await completeSessionAction(s.id);
                    const rect = el.getBoundingClientRect();
                    burst({ x: (rect.left + rect.width / 2) / innerWidth, y: rect.top / innerHeight });
                    rewardToast(t, r?.reward, r?.milestone ? t("Milestone: {name}", { name: r.milestone }) : s.title, {
                      label: t("Undo"),
                      run: () => void reopenSessionAction(s.id).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))),
                    });
                  }, () => onOpenChange(false));
                }}
              >
                <Check /> {t("Mark done")}</Button>
              {s.status !== "skipped" && (
                <Button
                  variant="ghost"
                  size="lg"
                  loading={busy === "skip"}
                  onClick={() =>
                    act("skip", () => skipSessionAction(s.id), () => {
                      onOpenChange(false);
                      toast(t("Session skipped. The rest of your plan stays the same."), {
                        action: { label: t("Undo"), onClick: () => void reopenSessionAction(s.id).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))) },
                      });
                    })
                  }
                >
                  <SkipForward /> {t("Skip")}</Button>
              )}
            </>
          ) : (
            <Button variant="outline" loading={busy === "reopen"} onClick={() => act("reopen", () => reopenSessionAction(s.id))}>
              <RotateCcw /> {t("Mark as not done")}</Button>
          )}
        </div>

        {s.steps.length > 0 && (
          <div>
            <div className="mb-3 text-[16px] font-semibold tracking-[-0.02em] text-ink">{t("Steps")}</div>
            <ol className="space-y-2">
              {s.steps.map((st, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex gap-3 rounded-2xl border border-line p-3"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-wash text-[13px] font-semibold text-ink">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 break-words font-medium text-ink">{st.title}</span>
                      <span className="tabular shrink-0 text-[13px] text-muted">{st.minutes} {t("min")}</span>
                    </div>
                    {st.tip && <p className="mt-0.5 text-[13px] text-muted">{st.tip}</p>}
                  </div>
                </motion.li>
              ))}
            </ol>
          </div>
        )}

        {s.resources.length > 0 && (
          <div>
            <div className="mb-3 text-[16px] font-semibold tracking-[-0.02em] text-ink">{t("Videos and reading")}</div>
            {/* grid-cols-1 (minmax(0,1fr)) + min-w-0: a long title truncates instead of widening the whole sheet. */}
            <div className="grid grid-cols-1 gap-2">
              {s.resources.map((r, i) => (
                <a
                  key={i}
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-line p-3 transition hover:border-line-strong hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium leading-snug text-ink wrap-anywhere" title={r.title}>{r.title}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted">{resourceMeta(r, t)}</span>
                  </span>
                  <ExternalLink className="size-4 shrink-0 text-faint transition group-hover:text-ink" />
                </a>
              ))}
            </div>
          </div>
        )}

        <form
          className="rounded-2xl border border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (date === s.date && start === s.start) return;
            const before = { date: s.date, start: s.start };
            act("move", () => rescheduleSessionAction(s.id, { date, start }), () =>
              toast(t("Moved. Google Calendar follows in a moment."), {
                action: { label: t("Undo"), onClick: () => void rescheduleSessionAction(s.id, before).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))) },
              }),
            );
          }}
        >
          <div className="mb-3 text-[16px] font-semibold tracking-[-0.02em] text-ink">{t("Move to another time")}</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="s-date">{t("Day")}</Label>
              <Input id="s-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="s-time">{t("Start")}</Label>
              <Input id="s-time" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
          </div>
          {clash && (
            <p role="status" className="mt-2 text-[13px] text-amber">
              {t("Overlaps {title} at {time}.", { title: clash.s.title, time: clash.s.start })}
            </p>
          )}
          {!validTime && (date || start) && <p role="status" className="mt-2 text-[13px] text-red">{t("Pick a day and a start time.")}</p>}
          <Button type="submit" className="mt-3" variant="soft" size="sm" disabled={!validTime || (date === s.date && start === s.start)} loading={busy === "move"}>
            {clash ? t("Save anyway") : t("Save new time")}</Button>
        </form>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[16px] font-semibold tracking-[-0.02em] text-ink">{t("Notes")}</div>
            <VoiceButton size="sm" onText={(t) => setNote((n) => (n ? `${n} ${t}` : t))} />
          </div>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              // Enter saves the note; Shift+Enter starts a new line.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && note !== s.note) {
                e.preventDefault();
                act("note", () => saveNoteAction(s.id, note), () => toast(t("Note saved")));
              }
            }}
            placeholder={t("What went well, what felt hard… (or press the mic and talk)")}
          />
          {note !== s.note && (
            <Button className="mt-2" size="sm" variant="soft" loading={busy === "note"} onClick={() => act("note", () => saveNoteAction(s.id, note), () => toast(t("Note saved")))}>
              {t("Save note")}</Button>
          )}
        </div>

        <div className="border-t border-line pt-4">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] text-body">{t("Delete this session for good?")}</span>
              <Button variant="danger" size="sm" loading={busy === "delete"} onClick={() => act("delete", () => deleteSessionAction(s.id), () => onOpenChange(false))}>
                {t("Delete")}</Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                {t("Keep it")}</Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" className="text-muted" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> {t("Delete session")}</Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

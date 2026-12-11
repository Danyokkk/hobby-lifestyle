"use client";
import { useLocale, useT } from "@/lib/i18n-client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { rescheduleSessionAction } from "@/app/actions";
import { PageHeader } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import { SessionSheet, formatDay } from "@/components/app/session-sheet";
import { addDays, cn, DAY_NAMES, isoDate, minutesToTime, parseIso, timeToMinutes, weekStart } from "@/lib/utils";
import { useOpenRow, useSynced } from "@/lib/hooks";
import { HobbyIcon } from "@/components/ui/hobby-icon";

type View = "day" | "week" | "month" | "agenda";
const HOUR_PX = 56;
const START_H = 6;
const END_H = 23;

export function CalendarView({ rows, date, view }: { rows: SessionWithGoal[]; date: string; view: View }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [local, setLocal] = useSynced(rows);
  const [open, setOpen] = useOpenRow<SessionWithGoal>(local);

  const nav = (d: string, v: View = view) => router.push(`${pathname}?date=${d}&view=${v}`, { scroll: false });
  const step = view === "month" ? 30 : view === "day" ? 1 : 7;
  const shift = (dir: number) => {
    if (view === "month") {
      const d = parseIso(date);
      d.setMonth(d.getMonth() + dir, 1);
      nav(isoDate(d));
    } else nav(addDays(date, dir * step));
  };

  const title =
    view === "month"
      ? parseIso(date).toLocaleDateString(locale, { month: "long", year: "numeric" })
      : view === "day"
        ? formatDay(date, locale)
        : (() => {
            const ws = weekStart(date);
            const we = addDays(ws, 6);
            const a = parseIso(ws);
            const b = parseIso(we);
            return `${a.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${b.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
          })();

  const move = async (id: string, newDate: string, start: string) => {
    setLocal((rs) => rs.map((r) => (r.s.id === id ? { ...r, s: { ...r.s, date: newDate, start } } : r)));
    try {
      await rescheduleSessionAction(id, { date: newDate, start });
      toast(t("Moved to {when}", { when: `${formatDay(newDate, locale)}, ${start}` }), { description: t("Google Calendar follows in a moment.") });
      router.refresh();
    } catch {
      toast.error(t("Could not move it."));
      setLocal(rows);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("Calendar")}
        title={title}
        actions={
          <>
            <div data-tour="cal-views">
            <Segmented
              value={view}
              onChange={(v) => nav(date, v)}
              layoutId="cal-view"
              options={[
                { value: "day", label: t("Day") },
                { value: "week", label: t("Week") },
                { value: "month", label: t("Month") },
                { value: "agenda", label: t("Agenda") },
              ]}
            />
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label={t("Previous")}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" onClick={() => nav(isoDate())}>
                {t("Today")}</Button>
              <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label={t("Next")}>
                <ChevronRight />
              </Button>
            </div>
          </>
        }
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={view + date}
          data-tour="cal-grid"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          {view === "week" && <TimeGrid days={7} start={weekStart(date)} rows={local} onOpen={setOpen} onMove={move} />}
          {view === "day" && <TimeGrid days={1} start={date} rows={local} onOpen={setOpen} onMove={move} />}
          {view === "month" && <Month date={date} rows={local} onOpen={setOpen} onDay={(d) => nav(d, "day")} />}
          {view === "agenda" && <Agenda from={date} rows={local} onOpen={setOpen} />}
        </motion.div>
      </AnimatePresence>

      <SessionSheet row={open} open={!!open} onOpenChange={(v) => !v && setOpen(null)} />
    </div>
  );
}

function statusStyle(r: SessionWithGoal): React.CSSProperties {
  const c = r.g.color;
  if (r.s.status === "done") return { background: `color-mix(in srgb, ${c} 16%, var(--surface))`, borderColor: `color-mix(in srgb, ${c} 40%, transparent)` };
  if (r.s.status === "skipped") return { background: "var(--wash)", borderColor: "var(--line)", opacity: 0.6 };
  return { background: `color-mix(in srgb, ${c} 10%, var(--surface))`, borderColor: c };
}

function TimeGrid({
  days,
  start,
  rows,
  onOpen,
  onMove,
}: {
  days: number;
  start: string;
  rows: SessionWithGoal[];
  onOpen: (r: SessionWithGoal) => void;
  onMove: (id: string, date: string, start: string) => void;
}) {
  const t = useT();
  const today = isoDate();
  const cols = Array.from({ length: days }, (_, i) => addDays(start, i));
  const gridRef = React.useRef<HTMLDivElement>(null);
  const [now, setNow] = React.useState<number | null>(null);
  React.useEffect(() => {
    const t = () => {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes());
    };
    t();
    const id = setInterval(t, 60_000);
    return () => clearInterval(id);
  }, []);
  const height = (END_H - START_H) * HOUR_PX;

  return (
    <div className="card overflow-hidden p-0">
      <div className="grid border-b border-line" style={{ gridTemplateColumns: `56px repeat(${days}, minmax(0,1fr))` }}>
        <div />
        {cols.map((d) => {
          const dd = parseIso(d);
          const isToday = d === today;
          return (
            <div key={d} className="border-l border-line px-2 py-3 text-center">
              <div className="text-[12px] text-faint">{t(DAY_NAMES[(dd.getDay() + 6) % 7]!)}</div>
              <div className={cn("mx-auto mt-0.5 grid size-8 place-items-center rounded-full text-[15px] font-semibold", isToday ? "bg-accent text-white" : "text-ink")}>{dd.getDate()}</div>
            </div>
          );
        })}
      </div>
      <div className="max-h-[68vh] overflow-y-auto">
        <div ref={gridRef} className="relative grid" style={{ gridTemplateColumns: `56px repeat(${days}, minmax(0,1fr))`, height }}>
          <div className="relative">
            {Array.from({ length: END_H - START_H }, (_, i) => (
              <div key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-faint tabular" style={{ top: i * HOUR_PX }}>
                {i ? `${String(START_H + i).padStart(2, "0")}:00` : ""}
              </div>
            ))}
          </div>
          {cols.map((d, ci) => (
            <div key={d} className={cn("relative border-l border-line", d === today && "bg-accent-wash/30")}>
              {Array.from({ length: END_H - START_H }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR_PX }} />
              ))}
              {d === today && now !== null && now >= START_H * 60 && now <= END_H * 60 && (
                <div className="absolute inset-x-0 z-10" style={{ top: ((now - START_H * 60) / 60) * HOUR_PX }}>
                  <div className="relative h-0.5 bg-accent">
                    <span className="absolute -left-1 -top-[3px] size-2 rounded-full bg-accent" />
                  </div>
                </div>
              )}
              {rows
                .filter((r) => r.s.date === d)
                .map((r) => (
                  <Block key={r.s.id} r={r} colIndex={ci} cols={cols} gridRef={gridRef} onOpen={onOpen} onMove={onMove} />
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Block({
  r,
  colIndex,
  cols,
  gridRef,
  onOpen,
  onMove,
}: {
  r: SessionWithGoal;
  colIndex: number;
  cols: string[];
  gridRef: React.RefObject<HTMLDivElement | null>;
  onOpen: (r: SessionWithGoal) => void;
  onMove: (id: string, date: string, start: string) => void;
}) {
  const startMin = timeToMinutes(r.s.start);
  const top = ((startMin - START_H * 60) / 60) * HOUR_PX;
  const h = Math.max(26, (r.s.minutes / 60) * HOUR_PX - 3);
  const dragged = React.useRef(false);
  return (
    <motion.button
      layoutId={`blk-${r.s.id}`}
      drag={r.s.status !== "done"}
      dragMomentum={false}
      dragSnapToOrigin
      whileDrag={{ scale: 1.04, zIndex: 50, boxShadow: "var(--shadow-float)", cursor: "grabbing" }}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(_, info) => {
        const grid = gridRef.current;
        if (!grid) return;
        const colW = (grid.clientWidth - 56) / cols.length;
        const dCol = Math.round(info.offset.x / colW);
        const dMin = Math.round(((info.offset.y / HOUR_PX) * 60) / 15) * 15;
        const newCol = Math.min(cols.length - 1, Math.max(0, colIndex + dCol));
        const newStart = Math.min((END_H - 1) * 60, Math.max(START_H * 60, startMin + dMin));
        if (dCol !== 0 || dMin !== 0) onMove(r.s.id, cols[newCol]!, minutesToTime(newStart));
        setTimeout(() => (dragged.current = false), 50);
      }}
      onClick={() => !dragged.current && onOpen(r)}
      className="absolute inset-x-1 z-20 cursor-grab overflow-hidden rounded-xl border-l-[3px] border px-2 py-1 text-left"
      style={{ top, height: h, ...statusStyle(r) }}
    >
      <div className={cn("flex min-w-0 items-center gap-1 text-[12px] font-semibold text-ink", r.s.status === "done" && "line-through decoration-1")}>
        <HobbyIcon name={r.g.hobby} value={r.g.emoji} size="xs" framed={false} className="size-3 opacity-80" />
        <span className="truncate">{r.s.title}</span>
      </div>
      {h > 40 && (
        <div className="truncate text-[11px] text-muted tabular">
          {r.s.start}–{minutesToTime(startMin + r.s.minutes)}
        </div>
      )}
    </motion.button>
  );
}

function Month({ date, rows, onOpen, onDay }: { date: string; rows: SessionWithGoal[]; onOpen: (r: SessionWithGoal) => void; onDay: (d: string) => void }) {
  const t = useT();
  const first = `${date.slice(0, 7)}-01`;
  const gridStart = weekStart(first);
  const month = date.slice(0, 7);
  const today = isoDate();
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const monthRows = rows.filter((r) => r.s.date.startsWith(month));
  const done = monthRows.filter((r) => r.s.status === "done").length;
  return (
    <div>
      <p className="mb-3 text-[14px] text-muted">
        {monthRows.length ? t(monthRows.length === 1 ? "1 session this month · {done} done" : "{n} sessions this month · {done} done", { n: monthRows.length, done }) : t("No sessions this month.")}
      </p>
      <div className="card overflow-hidden p-0">
        <div className="grid grid-cols-7 border-b border-line">
          {DAY_NAMES.map((d) => (
            <div key={d} className="py-2.5 text-center text-[12px] font-medium text-faint">
              {t(d)}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const inMonth = d.startsWith(month);
            const items = rows.filter((r) => r.s.date === d);
            return (
              <motion.div
                key={d}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: i * 0.006 }}
                className={cn("min-h-[104px] border-b border-l border-line p-1.5 first:border-l-0 [&:nth-child(7n+1)]:border-l-0", !inMonth && "bg-surface-2/60")}
              >
                <button onClick={() => onDay(d)} className={cn("mb-1 grid size-7 place-items-center rounded-full text-[13px] transition hover:bg-wash", d === today ? "bg-accent font-semibold text-white hover:bg-accent" : inMonth ? "text-ink" : "text-faint")}>
                  {parseIso(d).getDate()}
                </button>
                <div className="space-y-1">
                  {items.slice(0, 3).map((r) => (
                    <button key={r.s.id} onClick={() => onOpen(r)} className="flex w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] text-ink" style={statusStyle(r)}>
                      <span className="size-1.5 shrink-0 rounded-full" style={{ background: r.g.color }} />
                      <span className="truncate">{r.s.start} {r.s.title}</span>
                    </button>
                  ))}
                  {items.length > 3 && <div className="px-1 text-[11px] text-faint">+{items.length - 3} {t("more")}</div>}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Agenda({ from, rows, onOpen }: { from: string; rows: SessionWithGoal[]; onOpen: (r: SessionWithGoal) => void }) {
  const locale = useLocale();
  const t = useT();
  const upcoming = rows.filter((r) => r.s.date >= from);
  const groups = new Map<string, SessionWithGoal[]>();
  for (const r of upcoming) groups.set(r.s.date, [...(groups.get(r.s.date) ?? []), r]);
  if (!groups.size) return <p className="text-muted">{t("Nothing planned from this day on.")}</p>;
  return (
    <div className="space-y-6">
      {[...groups.entries()].slice(0, 21).map(([d, items], gi) => (
        <motion.div key={d} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: gi * 0.03 }}>
          <div className="mb-2 flex items-baseline gap-3">
            <span className="text-[15px] font-semibold text-ink">{formatDay(d, locale)}</span>
            {d === isoDate() && <span className="text-[12px] font-medium text-accent">{t("Today")}</span>}
          </div>
          <div className="space-y-2">
            {items.map((r) => (
              <button key={r.s.id} onClick={() => onOpen(r)} className="card flex w-full items-center gap-4 p-4 text-left transition hover:border-line-strong">
                <span className="tabular w-24 shrink-0 text-[14px] text-muted">
                  {r.s.start}–{minutesToTime(timeToMinutes(r.s.start) + r.s.minutes)}
                </span>
                <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: r.g.color }} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate font-medium text-ink", r.s.status === "done" && "line-through")}>{r.s.title}</span>
                  <span className="flex items-center gap-1.5 text-[13px] text-muted">
                    <HobbyIcon name={r.g.hobby} value={r.g.emoji} size="xs" framed={false} className="size-3.5" />
                    {t(r.g.hobby)} {t("· week")}{" "}{r.s.week}
                  </span>
                </span>
                {r.s.status !== "planned" && <span className="text-[12px] capitalize text-faint">{r.s.status}</span>}
              </button>
            ))}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

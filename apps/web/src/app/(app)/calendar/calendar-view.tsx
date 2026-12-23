"use client";
import { useLocale, useT } from "@/lib/i18n-client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { useCoach } from "@/components/assistant/coach-store";
import { Check, ChevronLeft, ChevronRight, Clock, Download, Play, Plug, Plus } from "lucide-react";
import Link from "next/link";
import { AddSession } from "@/components/app/add-session";
import { Menu, MenuItem } from "@/components/ui/menu";
import { insideFreeTime, nextFreeSlot, overlapsAny, type FreeWindow, type Taken } from "@/lib/slots";
import type { SessionWithGoal } from "@/server/data";
import { rescheduleSessionAction } from "@/app/actions";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import { SessionSheet, formatDay } from "@/components/app/session-sheet";
import { addDays, cn, DAY_NAMES, isoDate, minutesToTime, parseIso, timeToMinutes, weekStart } from "@/lib/utils";
import { useOpenRow, useSynced } from "@/lib/hooks";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { useToday } from "@/lib/today-client";

type View = "day" | "week" | "month" | "agenda";
const HOUR_PX = 50;
const START_H = 6;
const END_H = 23;

type GoalLite = { id: string; hobby: string; emoji: string };

export function CalendarView({
  rows,
  date,
  view,
  free = [],
  minutes = 30,
  goals = [],
}: {
  rows: SessionWithGoal[];
  date: string;
  view: View;
  free?: FreeWindow[];
  minutes?: number;
  goals?: GoalLite[];
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const today = useToday();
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
        : view === "agenda"
          ? date === today
            ? t("From today")
            : t("From {day}", { day: parseIso(date).toLocaleDateString(locale, { day: "numeric", month: "long" }) })
          : (() => {
            const ws = weekStart(date);
            const we = addDays(ws, 6);
            const a = parseIso(ws);
            const b = parseIso(we);
            return `${a.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${b.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
          })();

  // Moving a session: never on top of another one (offer the next free slot instead), always with an Undo.
  const move = async (id: string, newDate: string, start: string, opts: { undo?: boolean } = {}) => {
    const row = local.find((r) => r.s.id === id);
    if (!row) return;
    const others = local.filter((r) => r.s.id !== id && r.s.status !== "skipped").map((r) => ({ date: r.s.date, start: r.s.start, minutes: r.s.minutes, title: r.s.title }));
    const clash = overlapsAny(newDate, start, row.s.minutes, others) as (Taken & { title?: string }) | null;
    if (clash && !opts.undo) {
      const slot = nextFreeSlot({ from: newDate, nowMinutes: newDate === today ? nowMinutes() : -60, minutes: row.s.minutes, free, taken: others, preferStart: start, days: 7, notice: 0 });
      toast.error(t("That overlaps {title} at {time}.", { title: clash.title ?? "", time: clash.start }), {
        description: slot ? t("Next free slot: {when}", { when: `${formatDay(slot.date, locale)}, ${slot.start}` }) : undefined,
        action: slot ? { label: t("Use it"), onClick: () => void move(id, slot.date, slot.start) } : undefined,
      });
      return;
    }
    const before = { date: row.s.date, start: row.s.start };
    setLocal((rs) => rs.map((r) => (r.s.id === id ? { ...r, s: { ...r.s, date: newDate, start } } : r)));
    try {
      await rescheduleSessionAction(id, { date: newDate, start });
      if (!opts.undo) {
        const outside = free.length > 0 && !insideFreeTime(newDate, start, row.s.minutes, free);
        toast(t("Moved to {when}", { when: `${formatDay(newDate, locale)}, ${start}` }), {
          description: outside ? t("That is outside your usual free time. Fine if it works for you.") : t("Google Calendar follows in a moment."),
          action: { label: t("Undo"), onClick: () => void move(id, before.date, before.start, { undo: true }) },
        });
      }
      router.refresh();
    } catch {
      toast.error(t("Could not move it."));
      setLocal(rows);
    }
  };
  const away = view === "month" ? date.slice(0, 7) !== today.slice(0, 7) : view === "week" ? weekStart(date) !== weekStart(today) : date !== today;

  const [adding, setAdding] = React.useState(false);

  return (
    <div>
      <PageHeader
        title={t("Your plan")}
        actions={
          <>
            {goals.length > 0 && (
              <Button variant="accent" onClick={() => setAdding(true)} data-ai-id="add-session">
                <Plus /> {t("Add session")}
              </Button>
            )}
            <Menu label={t("More")} guide="plan-more">
              <MenuItem icon={Clock} href="/settings#time">
                {t("Change your free time")}
              </MenuItem>
              <MenuItem icon={Plug} href="/connections">
                {t("Connect Google Calendar")}
              </MenuItem>
              <MenuItem icon={Download} href="/api/calendar/ics" download id="export-ics">
                {t("Download as a calendar file")}
              </MenuItem>
            </Menu>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-1 max-sm:w-full" data-ai-id="planner-nav">
          <Button variant="ghost" size="icon" onClick={() => shift(-1)} aria-label={t("Previous")} className="-ml-2">
            <ChevronLeft />
          </Button>
          <h2 className="min-w-0 truncate text-[17px] font-semibold tracking-[-0.02em] first-letter:uppercase max-sm:flex-1 max-sm:text-center">{title}</h2>
          <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label={t("Next")} className="max-sm:-mr-2">
            <ChevronRight />
          </Button>
          {away && (
            <Button variant="soft" size="sm" onClick={() => nav(today)}>
              {t("Today")}
            </Button>
          )}
        </div>
        <div data-tour="cal-views" className="max-sm:w-full">
          <Segmented
            value={view === "day" ? "week" : view}
            onChange={(v) => nav(date, v)}
            layoutId="cal-view"
            className="max-sm:flex max-sm:w-full max-sm:[&>button]:flex-1"
            options={[
              { value: "agenda", label: t("List") },
              { value: "week", label: t("Week") },
              { value: "month", label: t("Month") },
            ]}
          />
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={view + date}
          data-tour="cal-grid"
          initial={{ y: 8 }}
          animate={{ y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          {view === "week" && <TimeGrid days={7} start={weekStart(date)} rows={local} free={free} onOpen={setOpen} onMove={move} />}
          {view === "day" && <TimeGrid days={1} start={date} rows={local} free={free} onOpen={setOpen} onMove={move} />}
          {view === "month" && <Month date={date} rows={local} onOpen={setOpen} onDay={(d) => nav(d, "day")} />}
          {view === "agenda" && <Agenda from={date} rows={local} hasHobby={goals.length > 0} onOpen={setOpen} onAdd={() => setAdding(true)} />}
        </motion.div>
      </AnimatePresence>

      {(view === "week" || view === "day") && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
          {free.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="free-block inline-block size-3 rounded-[4px]" aria-hidden /> {t("Your free time")}
            </span>
          )}
          <span className="max-lg:hidden">{t("Drag a session to move it.")}</span>
        </p>
      )}

      <AddSession open={adding} onOpenChange={setAdding} goals={goals} defaultMinutes={minutes} day={view === "day" ? date : undefined} onAdded={(d) => nav(d)} />
      <SessionSheet row={open} open={!!open} onOpenChange={(v) => !v && setOpen(null)} others={local} />
    </div>
  );
}

function nowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function statusStyle(r: SessionWithGoal): React.CSSProperties {
  const c = r.g.color;
  if (r.s.status === "done") return { background: `color-mix(in srgb, ${c} 16%, var(--surface))`, borderColor: `color-mix(in srgb, ${c} 40%, transparent)` };
  if (r.s.status === "skipped") return { background: "var(--wash)", borderColor: "var(--line)", opacity: 0.6 };
  return { background: `color-mix(in srgb, ${c} 10%, var(--surface))`, borderColor: c };
}

/** Sessions the coach proposed, drawn where they would land until the person confirms or cancels. */
function Ghosts({ date }: { date: string }) {
  const { proposal, status } = useCoach();
  const reduce = useReducedMotion();
  if (!proposal || status === "applied") return null;
  return (
    <>
      {proposal.ops.map((o, i) => {
        const at = o.op === "add" ? { start: o.start, minutes: o.minutes, title: o.title } : o.op === "move" ? { start: o.start, minutes: 30, title: o.title } : null;
        if (!at || (o.op !== "add" && o.op !== "move") || o.date !== date) return null;
        const top = ((timeToMinutes(at.start) - START_H * 60) / 60) * HOUR_PX;
        return (
          <motion.div
            key={`${proposal.id}-${i}`}
            data-ai-id="planner-ghost"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: reduce ? 0 : i * 0.12, duration: 0.3 }}
            className="pointer-events-none absolute inset-x-1 z-20 overflow-hidden rounded-lg border-2 border-dashed border-accent bg-accent-wash/80 px-2 py-1 text-[12px] font-medium text-accent-deep"
            style={{ top, height: Math.max(26, (at.minutes / 60) * HOUR_PX - 3) }}
          >
            <span className="line-clamp-2">{at.title}</span>
          </motion.div>
        );
      })}
    </>
  );
}

function TimeGrid({
  days,
  start,
  rows,
  free,
  onOpen,
  onMove,
}: {
  days: number;
  start: string;
  rows: SessionWithGoal[];
  free: FreeWindow[];
  onOpen: (r: SessionWithGoal) => void;
  onMove: (id: string, date: string, start: string) => void;
}) {
  const t = useT();
  const today = useToday();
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

  // Open where something is: the hour before the first session (or free time) of these days.
  const scroller = React.useRef<HTMLDivElement>(null);
  const first = Math.min(
    ...rows.map((r) => timeToMinutes(r.s.start)),
    ...(rows.length ? [] : free.filter((w) => cols.some((d) => (parseIso(d).getDay() + 6) % 7 === w.day)).map((w) => timeToMinutes(w.start))),
  );
  const last = Math.max(...rows.filter((r) => r.s.status === "planned" && r.s.date >= today).map((r) => timeToMinutes(r.s.start) + r.s.minutes));
  React.useEffect(() => {
    const el = scroller.current;
    if (!el || !Number.isFinite(first)) return;
    const y = (m: number) => ((m - START_H * 60) / 60) * HOUR_PX;
    // Only what the screen really shows counts: on a phone the grid goes on behind the tab bar.
    const bar = matchMedia("(min-width: 1024px)").matches ? 0 : 92;
    const seen = window.innerHeight - el.getBoundingClientRect().top - bar;
    const room = (seen > 240 ? Math.min(seen, el.clientHeight) : el.clientHeight) - 76; // the day header stays on top
    const from = Math.max(0, y(first - 30));
    // What is still to come matters most: when both do not fit, show the evening rather than a finished morning.
    el.scrollTop = Number.isFinite(last) && y(last + 30) > from + room ? y(last + 30) - room : from;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the dates change, not when a session is dragged
  }, [start, days]);

  return (
    // Phones: a narrower time column, so each day column (and every session in it) is easier to tap.
    // The day header scrolls with the grid (sticky), so both share one width and the column lines meet
    // whether or not the grid shows a scrollbar.
    <div className="card overflow-hidden p-0 [--gutter:40px] sm:[--gutter:56px]">
      <div ref={scroller} className="max-h-[72vh] overflow-y-auto" data-ai-id="planner-scroll">
      <div className="sticky top-0 z-30 grid border-b border-line bg-surface" style={{ gridTemplateColumns: `var(--gutter) repeat(${days}, minmax(0,1fr))` }}>
        <div />
        {cols.map((d) => {
          const dd = parseIso(d);
          const isToday = d === today;
          return (
            <div key={d} className="border-l border-line px-2 py-3 text-center">
              <div className="text-[12px] text-faint">{t(DAY_NAMES[(dd.getDay() + 6) % 7]!)}</div>
              <div className={cn("mx-auto mt-0.5 grid size-8 place-items-center rounded-full text-[15px] font-semibold", isToday ? "bg-accent text-on-accent" : "text-ink")}>{dd.getDate()}</div>
            </div>
          );
        })}
      </div>
        <div ref={gridRef} className="relative grid" style={{ gridTemplateColumns: `var(--gutter) repeat(${days}, minmax(0,1fr))`, height }}>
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
              {free
                .filter((w) => w.day === (parseIso(d).getDay() + 6) % 7)
                .map((w, wi) => {
                  const a = Math.max(START_H * 60, timeToMinutes(w.start));
                  const b = Math.min(END_H * 60, timeToMinutes(w.end));
                  if (b <= a) return null;
                  return (
                    <div
                      key={wi}
                      aria-hidden
                      className="free-block pointer-events-none absolute inset-x-0.5 rounded-lg"
                      style={{ top: ((a - START_H * 60) / 60) * HOUR_PX, height: ((b - a) / 60) * HOUR_PX }}
                    />
                  );
                })}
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
              <Ghosts date={d} />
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
        const colW = (grid.clientWidth - (grid.firstElementChild?.clientWidth ?? 56)) / cols.length;
        const dCol = Math.round(info.offset.x / colW);
        const dMin = Math.round(((info.offset.y / HOUR_PX) * 60) / 15) * 15;
        const newCol = Math.min(cols.length - 1, Math.max(0, colIndex + dCol));
        const newStart = Math.min((END_H - 1) * 60, Math.max(START_H * 60, startMin + dMin));
        if (dCol !== 0 || dMin !== 0) onMove(r.s.id, cols[newCol]!, minutesToTime(newStart));
        setTimeout(() => (dragged.current = false), 50);
      }}
      onClick={() => !dragged.current && onOpen(r)}
      // Dragging by keyboard: Alt+Up/Down moves 15 minutes, Alt+Left/Right a day (Undo in the toast).
      onKeyDown={(e) => {
        if (!e.altKey || r.s.status === "done") return;
        const step = { ArrowUp: [0, -15], ArrowDown: [0, 15], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
        if (!step) return;
        e.preventDefault();
        const col = Math.min(cols.length - 1, Math.max(0, colIndex + step[0]!));
        const at = Math.min((END_H - 1) * 60, Math.max(START_H * 60, startMin + step[1]!));
        if (col !== colIndex || at !== startMin) onMove(r.s.id, cols[col]!, minutesToTime(at));
      }}
      data-session-block={r.s.status}
      aria-label={`${r.s.title}, ${r.s.start}`}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
      className="absolute inset-x-0.5 z-20 cursor-grab overflow-hidden rounded-xl border-l-[3px] border px-1 py-1 text-left sm:inset-x-1 sm:px-2"
      style={{ top, height: h, ...statusStyle(r) }}
    >
      <div className="flex min-w-0 items-center gap-1 text-[12px] font-semibold text-ink">
        {/* A week on a phone leaves about 40 px a day: the hobby's icon is readable there, one letter of the title is not. */}
        {r.s.status === "done" ? <Check className={cn("size-3 shrink-0", cols.length > 1 && "max-sm:mx-auto max-sm:size-4")} strokeWidth={3} aria-hidden /> : <HobbyIcon name={r.g.hobby} value={r.g.emoji} size="xs" framed={false} className={cn("size-3 opacity-80", cols.length > 1 && "max-sm:mx-auto max-sm:size-4")} />}
        <span className={cn("truncate", cols.length > 1 && "max-sm:hidden")}>{r.s.title}</span>
      </div>
      {h > 40 && (
        <div className={cn("truncate text-[11px] text-muted tabular", cols.length > 1 && "max-sm:hidden")}>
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
  const today = useToday();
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
                className={cn("min-h-[68px] md:min-h-[104px] border-b border-l border-line p-1.5 max-md:text-center first:border-l-0 [&:nth-child(7n+1)]:border-l-0", !inMonth && "bg-surface-2/60")}
              >
                <button onClick={() => onDay(d)} className={cn("mb-1 grid size-7 place-items-center rounded-full text-[13px] max-md:mx-auto md:min-h-7 transition hover:bg-wash", d === today ? "bg-accent font-semibold text-on-accent hover:bg-accent" : inMonth ? "text-ink" : "text-faint")}>
                  {parseIso(d).getDate()}
                </button>
                {/* Phones: 50 px a day is too narrow for words, so a mark per session; the day opens on tap. */}
                <button onClick={() => onDay(d)} tabIndex={-1} aria-hidden className="flex w-full flex-wrap justify-center gap-1 md:hidden">
                  {items.map((r) => (
                    <span key={r.s.id} className={cn("size-2.5 rounded-full border-2", r.s.status === "skipped" && "opacity-30")} style={{ borderColor: r.g.color, background: r.s.status === "done" ? r.g.color : undefined }} />
                  ))}
                </button>
                <div className="hidden space-y-1 md:block">
                  {items.slice(0, 3).map((r) => (
                    <button key={r.s.id} onClick={() => onOpen(r)} className="flex min-h-6 w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] text-ink" style={statusStyle(r)}>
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

/** What is coming, day by day: the easiest view to read, and the first one on a phone. */
function Agenda({ from, rows, hasHobby, onOpen, onAdd }: { from: string; rows: SessionWithGoal[]; hasHobby: boolean; onOpen: (r: SessionWithGoal) => void; onAdd: () => void }) {
  const today = useToday();
  const locale = useLocale();
  const t = useT();
  const groups = new Map<string, SessionWithGoal[]>();
  for (const r of rows) if (r.s.date >= from) groups.set(r.s.date, [...(groups.get(r.s.date) ?? []), r]);
  if (!groups.size)
    return (
      <div className="panel px-6 py-14 text-center">
        <p className="mx-auto max-w-sm text-[17px] text-muted">{hasHobby ? t("Nothing is planned from here on.") : t("Your sessions will show up here once you have a hobby.")}</p>
        {hasHobby ? (
          <Button className="mt-5" variant="outline" onClick={onAdd}>
            <Plus /> {t("Add session")}
          </Button>
        ) : (
          <Button asChild className="mt-5" variant="accent">
            <Link href="/new">{t("Build my plan")}</Link>
          </Button>
        )}
      </div>
    );
  return (
    <ol className="panel divide-y divide-line px-4 sm:px-7">
      {[...groups.entries()].slice(0, 21).map(([d, items]) => (
        <li key={d} className="grid gap-x-6 py-4 sm:py-5 md:grid-cols-[210px_minmax(0,1fr)]">
          <h3 className="text-[15px] font-semibold text-ink first-letter:uppercase md:pt-3">
            {d === today ? <span className="text-accent-deep">{t("Today")}</span> : d === addDays(today, 1) ? t("Tomorrow") : parseIso(d).toLocaleDateString(locale, { weekday: "long" })}
            <span className="ml-2 font-normal text-muted">{parseIso(d).toLocaleDateString(locale, { day: "numeric", month: "long" })}</span>
          </h3>
          <ul className="min-w-0">
            {items.map((r) => (
              <li key={r.s.id} className="relative flex items-center gap-2">
                <button onClick={() => onOpen(r)} className="-mx-2 flex min-h-14 min-w-0 flex-1 items-center gap-3.5 rounded-2xl px-2 py-2 text-left transition hover:bg-wash/60">
                  <HobbyIcon name={r.g.hobby} value={r.g.emoji} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[15px] font-medium text-ink", r.s.status === "skipped" && "text-faint line-through")}>{r.s.title}</span>
                    <span className="block truncate text-[13px] text-muted">
                      <span className="tabular">
                        {r.s.start}–{minutesToTime(timeToMinutes(r.s.start) + r.s.minutes)}
                      </span>
                      , {t(r.g.hobby)}
                    </span>
                  </span>
                  {r.s.status === "done" && (
                    <span className="inline-flex items-center gap-1 text-[13px] font-medium text-green">
                      <Check className="size-4" aria-hidden /> {t("Done")}
                    </span>
                  )}
                  {r.s.status === "skipped" && <span className="text-[13px] text-muted">{t("Skipped")}</span>}
                </button>
                {d === today && r.s.status === "planned" && (
                  <Button asChild size="sm" variant="accent">
                    <Link href={`/lesson/${r.s.id}`}>
                      <Play className="fill-current" /> {t("Start")}
                    </Link>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

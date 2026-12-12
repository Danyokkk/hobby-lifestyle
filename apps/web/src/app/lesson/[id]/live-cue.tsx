"use client";
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Clock, Flame, Heart, MessageCircle, NotebookPen, Sparkles, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { closingCue, cueQuestion, liveCues } from "@/lib/cues";
import type { Phase } from "@/lib/lesson";
import { useT } from "@/lib/i18n-client";
import type { Insight, InsightKind } from "@/server/lesson-insights";
import { cn } from "@/lib/utils";

/**
 * The coach's live comments around the timer: short lines that appear at different places around the
 * ring, a few at a time, and change while you practise. Some are about you (your last notes, what you
 * asked the coach, how your last sessions went, your streak and goal), some about the step, and some
 * react to what is happening now (a new step, halfway, the last 30 seconds, the coach's latest answer).
 * Tap one to ask the coach about it.
 */
export type CueKind = InsightKind | "cue" | "event";
export type CueEvent = { n: number; text: string; kind: CueKind };
type Item = { text: string; kind: CueKind; ask: string };
type Bubble = Item & { key: number; slot: number; until: number };

const ICON: Record<CueKind, LucideIcon> = {
  note: NotebookPen,
  mood: Heart,
  chat: MessageCircle,
  coach: Sparkles,
  progress: TrendingUp,
  focus: TrendingUp,
  streak: Flame,
  goal: Target,
  back: Heart,
  time: Clock,
  cue: Sparkles,
  event: Sparkles,
};
const LABEL: Record<CueKind, string> = {
  note: "From your notes",
  chat: "From your chat",
  coach: "Coach",
  cue: "Coach",
  event: "Coach",
  mood: "For you",
  focus: "For you",
  back: "For you",
  progress: "For you",
  streak: "For you",
  goal: "For you",
  time: "For you",
};

// Very short screens (an iPhone SE in landscape-ish heights): two lines, no label, so the clock stays clear.
// Places around the ring: corners on every screen, the middle of each side where there is room (xl).
// Row: phones never show two in the same row (side by side they would overlap).
const SLOTS = [
  { cls: "left-0 top-0 origin-bottom-right", row: 0 },
  { cls: "right-0 top-0 origin-bottom-left", row: 0 },
  { cls: "right-0 bottom-0 origin-top-left", row: 2 },
  { cls: "left-0 bottom-0 origin-top-right", row: 2 },
  { cls: "left-0 top-1/2 -translate-y-1/2 origin-right", row: 1 },
  { cls: "right-0 top-1/2 -translate-y-1/2 origin-left", row: 1 },
];
const ORDER = [0, 2, 1, 3, 5, 4];
const WIDE = "(min-width: 1280px)";
// On short screens the step's tip is hidden under the title, so the comments carry it instead.
const SHORT = "(max-height: 740px)";
const tipOf = (tip?: string) => (tip && matchMedia(SHORT).matches ? tip : undefined);

export function LiveComments(props: {
  insights: Insight[];
  hobby: string;
  phase: Phase;
  step: number;
  tip?: string;
  left: number;
  total: number;
  running: boolean;
  started: boolean;
  color: string;
  lang: string;
  event?: CueEvent | null;
  onAsk: (question: string) => void;
}) {
  const t = useT();
  const reduce = useReducedMotion();
  const [bubbles, setBubbles] = React.useState<Bubble[]>([]);
  const [announce, setAnnounce] = React.useState("");
  const p = React.useRef(props);
  React.useEffect(() => {
    p.current = props;
  });
  const shown = React.useRef<Bubble[]>([]);
  const st = React.useRef({ nextAt: 0, order: -1, cue: 0, turn: 0, key: 0, seen: new Map<string, number>(), queue: [] as Item[] });

  const more = React.useCallback((text: string) => (p.current.lang === "ru" ? `Подскажи подробнее: «${text}»` : `Tell me more about this: "${text}"`), []);

  /** The next line: queued events first, then a mix of lines about you and lines about the step. */
  const pick = React.useCallback((): Item => {
    const s = st.current;
    const q = p.current;
    const queued = s.queue.shift();
    if (queued) return queued;
    const visible = new Set(shown.current.map((b) => b.text));
    const personal = q.insights.filter((i) => (!i.phase || i.phase === q.phase) && !visible.has(i.text));
    const wantPersonal = !q.started || s.turn % 3 === 0;
    s.turn++;
    if (wantPersonal && personal.length) {
      const pickIt = [...personal].sort((a, b) => (s.seen.get(a.id) ?? 0) - (s.seen.get(b.id) ?? 0))[0]!;
      s.seen.set(pickIt.id, (s.seen.get(pickIt.id) ?? 0) + 1);
      return { text: pickIt.text, kind: pickIt.kind, ask: more(pickIt.text) };
    }
    const tip = tipOf(q.tip);
    const cues = [...(tip ? [tip] : []), ...liveCues(q.hobby, q.phase, q.lang)].filter((c) => !visible.has(c));
    const pool = cues.length ? cues : liveCues(q.hobby, q.phase, q.lang);
    const text = pool[s.cue++ % pool.length]!;
    return { text, kind: "cue", ask: cueQuestion(q.phase, q.lang) };
  }, [more]);

  const spawn = React.useCallback(() => {
    const s = st.current;
    const wide = matchMedia(WIDE).matches;
    const max = wide ? 3 : 2;
    const slots = wide ? 6 : 4;
    const item = pick();
    let list = shown.current.filter((b) => b.until > Date.now());
    if (list.some((b) => b.text === item.text)) return;
    if (list.length >= max) list = list.slice(1);
    const usedSlots = new Set(list.map((b) => b.slot));
    const usedRows = new Set(list.map((b) => SLOTS[b.slot]!.row));
    const free = (i: number) => i < slots && !usedSlots.has(i) && (wide || !usedRows.has(SLOTS[i]!.row));
    let slot = -1;
    for (let k = 1; k <= ORDER.length; k++) {
      const o = (s.order + k) % ORDER.length;
      if (free(ORDER[o]!)) {
        slot = ORDER[o]!;
        s.order = o;
        break;
      }
    }
    if (slot < 0) {
      list = list.slice(1);
      slot = ORDER.find((i) => i < slots && !list.some((b) => b.slot === i)) ?? 0;
    }
    const life = p.current.running ? 11_000 : 15_000;
    const next = [...list, { ...item, key: ++s.key, slot, until: Date.now() + life }];
    shown.current = next;
    setBubbles(next);
    if (item.kind === "event" || item.kind === "coach") setAnnounce(item.text);
    s.nextAt = Date.now() + (p.current.running ? 5_500 : 8_000);
  }, [pick]);

  const push = React.useCallback(
    (item: Item) => {
      st.current.queue.unshift(item);
      spawn();
    },
    [spawn],
  );

  // One clock: retire old comments, bring new ones.
  React.useEffect(() => {
    const first = setTimeout(spawn, 350);
    const second = setTimeout(spawn, 1600);
    const id = setInterval(() => {
      const now = Date.now();
      if (shown.current.some((b) => b.until <= now)) {
        shown.current = shown.current.filter((b) => b.until > now);
        setBubbles(shown.current);
      }
      if (now >= st.current.nextAt) spawn();
    }, 1000);
    return () => {
      clearTimeout(first);
      clearTimeout(second);
      clearInterval(id);
    };
  }, [spawn]);

  // A new step: its tip first.
  const lastStep = React.useRef(props.step);
  React.useEffect(() => {
    if (props.step === lastStep.current) return;
    lastStep.current = props.step;
    const q = p.current;
    const id = setTimeout(() => push({ text: tipOf(q.tip) || liveCues(q.hobby, q.phase, q.lang)[0]!, kind: "cue", ask: cueQuestion(q.phase, q.lang) }), 0);
    return () => clearTimeout(id);
  }, [props.step, push]);

  // Halfway through a step, and its last 30 seconds.
  React.useEffect(() => {
    const { left, total, lang, phase } = p.current;
    if (total < 120) return;
    let text = "";
    if (left === Math.floor(total / 2)) text = t("Halfway through this step. Keep the quality high.");
    else if (left === 30) text = closingCue(lang);
    if (!text) return;
    const id = setTimeout(() => push({ text, kind: "event", ask: cueQuestion(phase, lang) }), 0);
    return () => clearTimeout(id);
  }, [props.left, push, t]);

  // Coming back after a pause.
  const wasRunning = React.useRef(false);
  React.useEffect(() => {
    const resumed = props.running && !wasRunning.current && p.current.started && p.current.left < p.current.total;
    wasRunning.current = props.running;
    st.current.nextAt = Math.min(st.current.nextAt, Date.now() + 2_000);
    if (!resumed) return;
    const id = setTimeout(() => push({ text: t("Back in. Pick up where you left off."), kind: "event", ask: cueQuestion(p.current.phase, p.current.lang) }), 0);
    return () => clearTimeout(id);
  }, [props.running, push, t]);

  // Something from outside: the coach's latest answer, a saved note.
  React.useEffect(() => {
    if (!props.event) return;
    const e = props.event;
    const id = setTimeout(() => push({ text: e.text, kind: e.kind, ask: more(e.text) }), 0);
    return () => clearTimeout(id);
  }, [props.event, push, more]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10" role="group" aria-label={t("Coach comments")}>
      <span className="sr-only" role="status" aria-live="polite">
        {announce}
      </span>
      <AnimatePresence>
        {bubbles.map((b) => {
          const Icon = ICON[b.kind];
          const top = SLOTS[b.slot]!.row === 0;
          return (
            <motion.button
              key={b.key}
              type="button"
              data-ai-id="live-cue"
              data-kind={b.kind}
              onClick={() => props.onAsk(b.ask)}
              initial={{ opacity: 0, scale: 0.88, y: top ? 10 : -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, filter: "blur(6px)" }}
              transition={{ duration: reduce ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "pointer-events-auto absolute w-[min(58%,250px)] text-left xl:w-[min(34%,240px)]",
                SLOTS[b.slot]!.cls,
              )}
            >
              <motion.span
                className="flex items-start gap-2 rounded-2xl border border-white/12 bg-[#0d0d0d]/70 px-3 py-2 [@media(max-height:640px)]:py-1.5 shadow-[0_12px_40px_-12px_rgb(0_0_0/70%)] backdrop-blur-md transition-colors hover:border-white/25 hover:bg-[#151515]/80"
                animate={reduce ? undefined : { y: [0, -3, 0] }}
                transition={reduce ? undefined : { duration: 5 + (b.key % 3), repeat: Infinity, ease: "easeInOut" }}
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full" style={{ background: b.kind === "cue" || b.kind === "event" || b.kind === "coach" ? props.color : "rgb(255 255 255 / 14%)" }}>
                  <Icon className="size-3 text-white" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/45 [@media(max-height:640px)]:hidden">{t(LABEL[b.kind])}</span>
                  <span className="line-clamp-3 text-[12.5px] leading-[1.3] text-white/90 sm:text-[13px] lg:line-clamp-4 lg:text-[13.5px] [@media(max-height:640px)]:line-clamp-2">{b.text}</span>
                </span>
              </motion.span>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

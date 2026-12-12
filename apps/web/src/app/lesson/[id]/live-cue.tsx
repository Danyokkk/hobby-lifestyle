"use client";
import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { closingCue, cueQuestion, liveCues } from "@/lib/cues";
import type { Phase } from "@/lib/lesson";

/**
 * The coach's live cue on the lesson screen: a new hint about every 20 seconds while the timer runs, matched
 * to the hobby and the phase (warm-up, practice, check, reflect). Tap it to ask the coach about this step.
 * Mount with key={step} so each step starts fresh.
 */
// Short screens (an iPhone SE): the cue also carries the step's tip, which is hidden there to make room.
const SHORT = "(max-height: 740px)";
const subscribe = (cb: () => void) => {
  const m = matchMedia(SHORT);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

export function LiveCue({ hobby, phase, step, tip, left, total, running, color, lang, onAsk }: {
  hobby: string;
  tip?: string;
  phase: Phase;
  step: number;
  left: number;
  total: number;
  running: boolean;
  color: string;
  lang: string;
  onAsk: (question: string) => void;
}) {
  const t = useT();
  const short = React.useSyncExternalStore(subscribe, () => matchMedia(SHORT).matches, () => false);
  const cues = React.useMemo(() => {
    const bank = liveCues(hobby, phase, lang);
    return short && tip ? [tip, ...bank] : bank;
  }, [hobby, phase, lang, short, tip]);
  // Each step starts on a different cue, so two practice steps in a row do not repeat themselves.
  const [n, setN] = React.useState(0);
  React.useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setN((x) => x + 1), 20_000);
    return () => clearInterval(id);
  }, [running]);
  const closing = running && total >= 120 && left > 0 && left <= 30;
  // The tip (when shown here) comes first; otherwise each step starts on a different cue.
  const at = short && tip ? n : n + step;
  const text = closing ? closingCue(lang) : cues[at % cues.length]!;

  return (
    <button
      type="button"
      onClick={() => onAsk(cueQuestion(phase, lang))}
      data-ai-id="live-cue"
      aria-label={`${t("Coach · tap to ask")}: ${text}`}
      className="mx-auto mt-3 flex w-full max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] px-3.5 py-2.5 text-left backdrop-blur transition hover:bg-white/[0.11] [@media(max-height:740px)]:mt-2 [@media(max-height:740px)]:py-2"
    >
      <span className="grid size-7 shrink-0 place-items-center rounded-full" style={{ background: color }}>
        <Sparkles className="size-3.5 text-white" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-white/50 [@media(max-height:740px)]:hidden">{t("Coach · tap to ask")}</span>
        <span role="status" aria-live="polite" className="block min-h-[2.5em] text-[14px] leading-snug text-white/90 [@media(max-height:740px)]:text-[13px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={text} className="block" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25 }}>
              {text}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    </button>
  );
}

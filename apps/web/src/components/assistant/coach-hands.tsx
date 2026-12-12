"use client";
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { MousePointer2, Pause, Play, Square, Timer } from "lucide-react";
import { toast } from "sonner";
import { findGuideTarget } from "@/components/guide/bus";
import { useT } from "@/lib/i18n-client";

/** The coach shows where things are: a pointer glides to an element (it never clicks for you). */
export function pointAt(target: string, text?: string) {
  window.dispatchEvent(new CustomEvent("hobby:cursor", { detail: { target, text } }));
}
/** A floating practice timer anyone can start (the coach, a button). */
export function startCoachTimer(minutes: number, label: string) {
  window.dispatchEvent(new CustomEvent("hobby:timer", { detail: { minutes, label } }));
}

export function AiCursor() {
  const reduce = useReducedMotion();
  const [pos, setPos] = React.useState<{ x: number; y: number; text?: string } | null>(null);
  const hide = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  React.useEffect(() => {
    const on = (e: Event) => {
      const { target, text } = (e as CustomEvent<{ target: string; text?: string }>).detail;
      let tries = 0;
      const find = () => {
        const el = findGuideTarget(target);
        if (!el) return void (++tries < 20 && setTimeout(find, 120));
        el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        setTimeout(() => {
          const r = el.getBoundingClientRect();
          setPos((p) => p ?? { x: window.innerWidth - 60, y: window.innerHeight - 60 });
          requestAnimationFrame(() => setPos({ x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2, text }));
        }, reduce ? 0 : 380);
        clearTimeout(hide.current);
        hide.current = setTimeout(() => setPos(null), 5000);
      };
      find();
    };
    window.addEventListener("hobby:cursor", on);
    return () => window.removeEventListener("hobby:cursor", on);
  }, [reduce]);

  return (
    <AnimatePresence>
      {pos && (
        <motion.div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-[70]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, x: pos.x, y: pos.y }}
          exit={{ opacity: 0 }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 20, mass: 0.8 }}
        >
          {!reduce && <motion.span className="absolute -left-4 -top-4 size-8 rounded-full bg-accent/30" animate={{ scale: [0.6, 1.6], opacity: [0.7, 0] }} transition={{ duration: 1.1, repeat: Infinity }} />}
          <MousePointer2 className="relative size-6 fill-accent text-white drop-shadow" strokeWidth={1.5} />
          {pos.text && <span className="absolute left-6 top-5 max-w-[220px] rounded-xl bg-ink px-2.5 py-1.5 text-[13px] leading-snug text-on-ink shadow-[var(--shadow-float)]">{pos.text}</span>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CoachTimer() {
  const t = useT();
  const [timer, setTimer] = React.useState<{ label: string; total: number; endsAt: number; left: number; paused: boolean } | null>(null);
  const [now, setNow] = React.useState(0);

  React.useEffect(() => {
    const on = (e: Event) => {
      const { minutes, label } = (e as CustomEvent<{ minutes: number; label: string }>).detail;
      const total = Math.max(1, Math.min(120, minutes)) * 60_000;
      const at = Date.now();
      setNow(at);
      setTimer({ label, total, endsAt: at + total, left: total, paused: false });
    };
    window.addEventListener("hobby:timer", on);
    return () => window.removeEventListener("hobby:timer", on);
  }, []);

  React.useEffect(() => {
    if (!timer || timer.paused) return;
    const id = setInterval(() => {
      if (Date.now() >= timer.endsAt) {
        clearInterval(id);
        setTimer(null);
        navigator.vibrate?.(200);
        toast.success(t("Time is up. Nice work."));
      } else setNow(Date.now());
    }, 500);
    return () => clearInterval(id);
  }, [timer, t]);

  if (!timer) return null;
  const left = timer.paused ? timer.left : Math.max(0, timer.endsAt - now);
  const mm = String(Math.floor(left / 60_000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  return (
    <div
      role="timer"
      aria-label={t("{label}: {time} left", { label: timer.label, time: `${mm}:${ss}` })}
      data-ai-id="coach-timer"
      className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+64px)] z-[58] flex -translate-x-1/2 items-center gap-2 rounded-full border border-line-strong bg-surface py-1.5 pl-3 pr-1.5 shadow-[var(--shadow-float)] lg:top-5"
    >
      <Timer className="size-4 text-accent" />
      <span className="max-w-[120px] truncate text-[13px] text-muted">{timer.label}</span>
      <span className="font-mono text-[15px] font-semibold tabular-nums text-ink">
        {mm}:{ss}
      </span>
      <button
        onClick={() => {
          const at = Date.now();
          setNow(at);
          setTimer((x) => (x ? (x.paused ? { ...x, paused: false, endsAt: at + x.left } : { ...x, paused: true, left: Math.max(0, x.endsAt - at) }) : x));
        }}
        className="grid size-8 place-items-center rounded-full text-ink hover:bg-wash"
        aria-label={timer.paused ? t("Resume") : t("Pause")}
      >
        {timer.paused ? <Play className="size-3.5 fill-current" /> : <Pause className="size-3.5 fill-current" />}
      </button>
      <button onClick={() => setTimer(null)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("Stop timer")}>
        <Square className="size-3 fill-current" />
      </button>
    </div>
  );
}

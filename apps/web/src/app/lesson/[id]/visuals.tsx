"use client";
import * as React from "react";
import { motion } from "motion/react";
import { Check, Minus, Pause, Play, Plus } from "lucide-react";
import type { Visual } from "@/server/assistant/tools";
import { useT } from "@/lib/i18n-client";
import { cn, youtubeId } from "@/lib/utils";

/* Visual aids the live coach can put next to a lesson. Sounds use Web Audio (no files). */

let audio: AudioContext | null = null;
function beep(freq: number, ms = 60, gain = 0.25) {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    o.type = "square";
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + ms / 1000 + 0.02);
  } catch {
    /* audio blocked */
  }
}

export function VisualCard({ v, color }: { v: Visual; color: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
      <div className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-white/50">{v.title}</div>
      {v.kind === "metronome" && <Metronome bpm={v.bpm} beats={v.beats} color={color} />}
      {v.kind === "breathing" && <Breathing inhale={v.inhale} hold={v.hold} exhale={v.exhale} rounds={v.rounds} color={color} />}
      {v.kind === "timer" && <Intervals work={v.work} rest={v.rest} rounds={v.rounds} color={color} />}
      {v.kind === "checklist" && <Checklist items={v.items} color={color} />}
      {v.kind === "video" && <Video url={v.url} title={v.title} />}
    </motion.div>
  );
}

function Metronome({ bpm: start, beats, color }: { bpm: number; beats: number; color: string }) {
  const t = useT();
  const [bpm, setBpm] = React.useState(start);
  const [on, setOn] = React.useState(false);
  const [beat, setBeat] = React.useState(-1);
  React.useEffect(() => {
    if (!on) return;
    let i = 0;
    const tick = () => {
      const b = i % beats;
      beep(b === 0 ? 1320 : 880, 50, b === 0 ? 0.3 : 0.18);
      setBeat(b);
      i++;
    };
    tick();
    const id = setInterval(tick, 60_000 / bpm);
    return () => clearInterval(id);
  }, [on, bpm, beats]);
  return (
    <div>
      <div className="flex items-center justify-between">
        <button onClick={() => setBpm((b) => Math.max(30, b - 4))} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/15" aria-label="−4">
          <Minus className="size-4" />
        </button>
        <div className="text-center">
          <div className="text-[34px] font-bold leading-none tabular">{bpm}</div>
          <div className="text-[11px] text-white/50">BPM</div>
        </div>
        <button onClick={() => setBpm((b) => Math.min(240, b + 4))} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/15" aria-label="+4">
          <Plus className="size-4" />
        </button>
      </div>
      <div className="mt-3 flex justify-center gap-2">
        {Array.from({ length: beats }, (_, i) => (
          <motion.span
            key={i}
            className="size-3.5 rounded-full"
            animate={{ scale: on && beat === i ? 1.35 : 1, opacity: on && beat === i ? 1 : 0.3 }}
            transition={{ duration: 0.08 }}
            style={{ background: i === 0 ? color : "white" }}
          />
        ))}
      </div>
      <button onClick={() => setOn((x) => !x)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-white text-[14px] font-semibold text-black">
        {on ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />} {on ? t("Stop") : t("Start")}
      </button>
    </div>
  );
}

function Breathing({ inhale, hold, exhale, rounds, color }: { inhale: number; hold: number; exhale: number; rounds: number; color: string }) {
  const t = useT();
  const phases = React.useMemo(
    () => [
      { label: t("Breathe in"), secs: inhale, scale: 1 },
      ...(hold ? [{ label: t("Hold"), secs: hold, scale: 1 }] : []),
      { label: t("Breathe out"), secs: exhale, scale: 0.55 },
    ],
    [t, inhale, hold, exhale],
  );
  const [on, setOn] = React.useState(false);
  const [pos, setPos] = React.useState({ round: 0, phase: 0, left: phases[0]!.secs });
  React.useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      setPos((p) => {
        if (p.left > 1) return { ...p, left: p.left - 1 };
        const nextPhase = (p.phase + 1) % phases.length;
        const nextRound = nextPhase === 0 ? p.round + 1 : p.round;
        if (nextRound >= rounds) {
          setOn(false);
          return { round: 0, phase: 0, left: phases[0]!.secs };
        }
        return { round: nextRound, phase: nextPhase, left: phases[nextPhase]!.secs };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [on, phases, rounds]);
  const ph = phases[pos.phase]!;
  return (
    <div className="flex flex-col items-center">
      <div className="relative grid size-36 place-items-center">
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{ background: `radial-gradient(circle, ${color}cc, ${color}22)` }}
          animate={{ scale: on ? ph.scale : 0.7 }}
          transition={{ duration: on ? ph.secs : 0.4, ease: "easeInOut" }}
        />
        <div className="relative text-center">
          <div className="text-[15px] font-semibold">{on ? ph.label : t("Ready")}</div>
          {on && <div className="text-[24px] font-bold tabular">{pos.left}</div>}
        </div>
      </div>
      <div className="mt-2 text-[12px] text-white/50">
        {t("Round {n} of {total}", { n: pos.round + 1, total: rounds })}
      </div>
      <button onClick={() => setOn((x) => !x)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-white text-[14px] font-semibold text-black">
        {on ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />} {on ? t("Stop") : t("Start")}
      </button>
    </div>
  );
}

function Intervals({ work, rest, rounds, color }: { work: number; rest: number; rounds: number; color: string }) {
  const t = useT();
  const [on, setOn] = React.useState(false);
  const [st, setSt] = React.useState({ round: 0, resting: false, left: work });
  React.useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      setSt((s) => {
        if (s.left > 1) {
          if (s.left <= 4) beep(660, 80, 0.15);
          return { ...s, left: s.left - 1 };
        }
        beep(1320, 220, 0.3);
        if (!s.resting && rest > 0) return { ...s, resting: true, left: rest };
        if (s.round + 1 >= rounds) {
          setOn(false);
          return { round: 0, resting: false, left: work };
        }
        return { round: s.round + 1, resting: false, left: work };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [on, work, rest, rounds]);
  const total = st.resting ? rest : work;
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-[13px] font-semibold" style={{ color: st.resting ? "#9be7b0" : color }}>
            {st.resting ? t("Rest") : t("Work")}
          </div>
          <div className="text-[40px] font-bold leading-none tabular">
            {String(Math.floor(st.left / 60)).padStart(2, "0")}:{String(st.left % 60).padStart(2, "0")}
          </div>
        </div>
        <div className="text-right text-[12px] text-white/50">{t("Round {n} of {total}", { n: st.round + 1, total: rounds })}</div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div className="h-full rounded-full" style={{ background: st.resting ? "#9be7b0" : color }} animate={{ width: `${(1 - st.left / Math.max(1, total)) * 100}%` }} transition={{ duration: 0.9, ease: "linear" }} />
      </div>
      <button onClick={() => setOn((x) => !x)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-white text-[14px] font-semibold text-black">
        {on ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />} {on ? t("Pause") : t("Start")}
      </button>
    </div>
  );
}

function Checklist({ items, color }: { items: string[]; color: string }) {
  const [done, setDone] = React.useState<boolean[]>(() => items.map(() => false));
  return (
    <div className="space-y-1">
      {items.map((it, i) => (
        <button key={i} onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))} className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-white/5">
          <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", done[i] ? "border-transparent" : "border-white/30")} style={done[i] ? { background: color } : undefined}>
            {done[i] && <Check className="size-3 text-white" strokeWidth={3} />}
          </span>
          <span className={cn("text-[14px]", done[i] ? "text-white/40 line-through" : "text-white/90")}>{it}</span>
        </button>
      ))}
    </div>
  );
}

function Video({ url, title }: { url: string; title: string }) {
  const id = youtubeId(url);
  if (!id)
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block min-w-0 truncate text-[14px] font-medium text-white underline underline-offset-2">
        {title}
      </a>
    );
  return (
    <div className="aspect-video w-full max-w-full overflow-hidden rounded-xl bg-black">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`}
        title={title}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="size-full"
      />
    </div>
  );
}

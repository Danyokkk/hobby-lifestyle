"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, ExternalLink, Pause, Play, SkipForward, Sparkles, X } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { completeSessionAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/primitives";
import { CheckBurst } from "@/components/ui/animated-icon";
import { VoiceButton } from "@/components/voice/voice-button";
import { bigCelebration } from "@/lib/celebrate";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

function fmt(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Plays a soft two-note chime when a step ends (Web Audio; no files). */
function chime() {
  try {
    const ctx = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.7);
    });
  } catch {
    /* audio blocked */
  }
}

export function LessonMode({ row }: { row: SessionWithGoal }) {
  const t = useT();
  const router = useRouter();
  const s = row.s;
  const steps = React.useMemo(() => (s.steps.length ? s.steps : [{ title: s.title, minutes: s.minutes, tip: s.detail }]), [s]);
  const [index, setIndex] = React.useState(0);
  const [left, setLeft] = React.useState(steps[0]!.minutes * 60);
  const [running, setRunning] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const [done, setDone] = React.useState<boolean[]>(() => steps.map(() => false));
  const [note, setNote] = React.useState(s.note);
  const [finished, setFinished] = React.useState<null | { points: number; level: number; levelUp: boolean; milestone: string | null }>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsed((e) => e + 1);
      setLeft((l) => {
        if (l <= 1) {
          chime();
          setDone((d) => d.map((v, i) => (i === index ? true : v)));
          if (index < steps.length - 1) {
            setIndex(index + 1);
            return steps[index + 1]!.minutes * 60;
          }
          setRunning(false);
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, index, steps]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const step = steps[index]!;
  const total = steps[index]!.minutes * 60;
  const progress = 1 - left / Math.max(1, total);
  const overall = (done.filter(Boolean).length + (done[index] ? 0 : progress)) / steps.length;

  const goTo = (i: number) => {
    setIndex(i);
    setLeft(steps[i]!.minutes * 60);
  };
  const nextStep = () => {
    setDone((d) => d.map((v, i) => (i === index ? true : v)));
    if (index < steps.length - 1) goTo(index + 1);
    else setRunning(false);
  };

  const finish = async () => {
    setSaving(true);
    setRunning(false);
    const r = await completeSessionAction(s.id, { focusSeconds: elapsed, note });
    setSaving(false);
    bigCelebration();
    setFinished({ points: r?.reward.points ?? 0, level: r?.reward.level ?? 1, levelUp: r?.reward.levelUp ?? false, milestone: r?.milestone ?? null });
    router.refresh();
  };

  const R = 132;
  const C = 2 * Math.PI * R;

  return (
    <div className="dark relative min-h-dvh overflow-hidden bg-[#070707] text-white">
      <motion.div
        className="pointer-events-none absolute left-1/2 top-[38%] size-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px]"
        style={{ background: row.g.color }}
        animate={{ opacity: running ? [0.22, 0.38, 0.22] : 0.16, scale: running ? [1, 1.08, 1] : 1 }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="grain pointer-events-none absolute inset-0" />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-white/10 text-[20px]">{row.g.emoji}</span>
          <div>
            <div className="text-[13px] text-white/55">
              {row.g.hobby} {t("· week")}{" "}{s.week} {t("· lesson")}</div>
            <div className="text-[15px] font-semibold">{s.title}</div>
          </div>
        </div>
        <Button asChild variant="ghost" size="icon" className="text-white/70 hover:bg-white/10 hover:text-white">
          <Link href="/today" aria-label={t("Close lesson")}>
            <X />
          </Link>
        </Button>
      </header>

      <div className="relative z-10 mx-auto h-1 max-w-5xl overflow-hidden rounded-full bg-white/10 px-0 sm:mx-8 lg:mx-auto">
        <motion.div className="h-full rounded-full" style={{ background: row.g.color }} animate={{ width: `${overall * 100}%` }} transition={{ duration: 0.5 }} />
      </div>

      <AnimatePresence mode="wait">
        {finished ? (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease }} className="relative z-10 mx-auto flex max-w-xl flex-col items-center px-6 pt-20 text-center">
            <motion.div initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="orb grid size-28 place-items-center rounded-full">
              <Check className="size-12 text-white" strokeWidth={3} />
            </motion.div>
            <h1 className="mt-8 text-[44px] font-bold leading-none tracking-[-0.04em] text-white">{t("Lesson done!")}</h1>
            <p className="mt-3 text-[17px] text-white/70">
              {Math.max(1, Math.round(elapsed / 60))} {t("focused minutes. That is how skills are built.")}</p>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="mt-8 flex flex-wrap justify-center gap-3">
              <span className="rounded-full bg-white/10 px-4 py-2 text-[15px] font-semibold">+{finished.points} XP</span>
              {finished.levelUp && <span className="rounded-full bg-accent px-4 py-2 text-[15px] font-semibold">{t("Level")}{" "}{finished.level}!</span>}
              {finished.milestone && <span className="rounded-full bg-white/10 px-4 py-2 text-[15px]">{t("🏁 Milestone:")}{" "}{finished.milestone}</span>}
            </motion.div>
            <div className="mt-10 flex gap-3">
              <Button asChild variant="accent" size="lg">
                <Link href="/today">
                  {t("Back to today")}{" "}<ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" className="bg-white/10 text-white hover:bg-white/15">
                <Link href="/stats">{t("See progress")}</Link>
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="lesson" className="relative z-10 mx-auto grid max-w-6xl gap-8 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex flex-col items-center">
              <AnimatePresence mode="wait">
                <motion.div key={index} initial={{ opacity: 0, y: 14, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -10, filter: "blur(8px)" }} transition={{ duration: 0.4, ease }} className="text-center">
                  <div className="text-[13px] font-medium uppercase tracking-[0.12em] text-white/45">
                    {t("Step {n} of {total}", { n: index + 1, total: steps.length })}
                  </div>
                  <h1 className="mx-auto mt-3 max-w-2xl text-[34px] font-bold leading-[1.05] tracking-[-0.035em] sm:text-[46px]">{step.title}</h1>
                  {step.tip && <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-white/65">{step.tip}</p>}
                </motion.div>
              </AnimatePresence>

              <div className="relative mt-10 grid place-items-center">
                <svg width={R * 2 + 24} height={R * 2 + 24} className="-rotate-90">
                  <circle cx={R + 12} cy={R + 12} r={R} stroke="rgb(255 255 255 / 8%)" strokeWidth={10} fill="none" />
                  <motion.circle cx={R + 12} cy={R + 12} r={R} stroke={row.g.color} strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={C} animate={{ strokeDashoffset: C * (1 - progress) }} transition={{ duration: 0.9, ease: "linear" }} />
                </svg>
                <div className="absolute text-center">
                  <div className="tabular text-[64px] font-bold leading-none tracking-[-0.04em]">{fmt(left)}</div>
                  <div className="mt-2 text-[13px] text-white/50">{running ? t("Focus. Space to pause.") : t("Press play when ready")}</div>
                </div>
              </div>

              <div className="mt-8 flex items-center gap-3">
                <motion.button whileTap={{ scale: 0.92 }} onClick={() => setRunning((r) => !r)} className="grid size-16 place-items-center rounded-full bg-white text-black shadow-[0_10px_40px_-10px_rgb(255_255_255/50%)]" aria-label={running ? "Pause" : "Play"}>
                  {running ? <Pause className="size-7 fill-current" /> : <Play className="ml-1 size-7 fill-current" />}
                </motion.button>
                <Button size="lg" className="bg-white/10 text-white hover:bg-white/15" onClick={nextStep}>
                  <SkipForward /> {index < steps.length - 1 ? t("Next step") : t("Step done")}
                </Button>
              </div>

              <Button variant="accent" size="xl" className="mt-10" loading={saving} onClick={finish}>
                <Sparkles /> {t("Finish lesson")}</Button>
            </div>

            <aside className="space-y-5">
              <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
                <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.1em] text-white/45">{t("Steps")}</div>
                <div className="space-y-1">
                  {steps.map((st, i) => (
                    <button key={i} onClick={() => goTo(i)} className={cn("flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition", i === index ? "bg-white/10" : "hover:bg-white/5")}>
                      <CheckBurst checked={done[i] ?? false} color={row.g.color} size={22} />
                      <span className={cn("flex-1 text-[14px]", done[i] ? "text-white/40 line-through" : "text-white/90")}>{st.title}</span>
                      <span className="tabular text-[12px] text-white/40">{st.minutes}′</span>
                    </button>
                  ))}
                </div>
              </div>

              {s.resources.length > 0 && (
                <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4">
                  <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.1em] text-white/45">{t("Tutorials for this lesson")}</div>
                  {s.resources.map((r, i) => (
                    <a key={i} href={r.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-2xl p-2.5 transition hover:bg-white/5">
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium text-white">{r.title}</span>
                        <span className="text-[12px] text-white/50">
                          {r.kind} · {r.source}
                        </span>
                      </span>
                      <ExternalLink className="size-4 shrink-0 text-white/40" />
                    </a>
                  ))}
                </div>
              )}

              <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white/45">{t("Notes")}</div>
                  <VoiceButton size="sm" className="bg-white/10 text-white hover:bg-white/15" onText={(t) => setNote((n) => (n ? `${n} ${t}` : t))} />
                </div>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("How did it go? Talk or type.")} className="border-white/10 bg-transparent text-white placeholder:text-white/35 focus:border-white/40 focus:shadow-none" />
              </div>
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

"use client";
import { useLang, useT } from "@/lib/i18n-client";
import { plural } from "@/lib/i18n";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { ArrowRight, BookOpen, Check, ExternalLink, Flag, Footprints, ListChecks, NotebookPen, Pause, Play, SkipForward, Sparkles, Timer, X } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { completeSessionAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/primitives";
import { CheckBurst } from "@/components/ui/animated-icon";
import { VoiceButton } from "@/components/voice/voice-button";
import { bigCelebration } from "@/lib/celebrate";
import { useNow } from "@/lib/hooks";
import { ease } from "@/lib/motion";
import { cn, resourceMeta, youtubeId } from "@/lib/utils";
import { PHASES, levelOfWeek, phaseOf, quickSteps } from "@/lib/lesson";
import { useWakeLock } from "@/lib/use-wake-lock";
import { queueCompletion } from "@/components/app/pending-sync";
import type { LibraryItem } from "@hobby/db";
import { CoachPanel, type CoachMsg } from "./coach-panel";
import { LiveComments, type CueEvent } from "./live-cue";
import type { Insight } from "@/server/lesson-insights";
import { HobbyIcon } from "@/components/ui/hobby-icon";

/** "1 focused minute." / "12 focused minutes." (and the Russian plural forms). */
function focusedLine(min: number, lang: string) {
  if (lang === "ru") return `${min} ${plural(min, lang, ["", ""], ["минута", "минуты", "минут"])} сосредоточенной практики. Так и растут навыки.`;
  return `${min} ${min === 1 ? "focused minute" : "focused minutes"}. That is how skills are built.`;
}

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

/** Where the lesson stands, kept on this device so leaving and coming back resumes it. */
type Saved = { index: number; left: number; elapsed: number; done: boolean[]; note: string; awayAt: number | null };
const key = (id: string) => `hl.lesson.${id}`;

type Tab = "coach" | "steps" | "tutorials" | "notes";

export function LessonMode({ row, quick, library = [], weeks = 1, insights = [] }: { row: SessionWithGoal; quick?: number; library?: LibraryItem[]; weeks?: number; insights?: Insight[] }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const s = row.s;
  const steps = React.useMemo(() => {
    const base = s.steps.length ? s.steps : [{ title: s.title, minutes: s.minutes, tip: s.detail }];
    return quick ? quickSteps(base, quick) : base;
  }, [s, quick]);
  const phases = React.useMemo(() => steps.map((st, i) => phaseOf(st.title, i, steps.length)), [steps]);
  const plannedMinutes = quick ?? s.minutes;
  const storeKey = quick ? `${key(s.id)}.q${quick}` : key(s.id);
  const [index, setIndex] = React.useState(0);
  const [left, setLeft] = React.useState(steps[0]!.minutes * 60);
  const [running, setRunning] = React.useState(false);
  useWakeLock(running);
  const [elapsed, setElapsed] = React.useState(0);
  const [done, setDone] = React.useState<boolean[]>(() => steps.map(() => false));
  const [note, setNote] = React.useState(s.note);
  const [awayAt, setAwayAt] = React.useState<number | null>(null);
  const [finished, setFinished] = React.useState<null | { points: number; level: number; levelUp: boolean; milestone: string | null; offline: boolean }>(null);
  const [saving, setSaving] = React.useState(false);
  const [tab, setTab] = React.useState<Tab>("coach");
  const [drawer, setDrawer] = React.useState(false);
  // A tapped live cue: open the coach (the drawer on phones) and ask it about this step.
  const [askCoach, setAskCoach] = React.useState<{ n: number; text: string } | null>(null);
  const asked = React.useRef(0);
  const claimAsk = React.useCallback((n: number) => {
    if (asked.current === n) return false;
    asked.current = n;
    return true;
  }, []);
  const askAbout = (text: string) => {
    setTab("coach");
    if (window.innerWidth < 1024) setDrawer(true);
    setAskCoach({ n: Date.now(), text });
  };
  const dragControls = useDragControls();
  const [restored, setRestored] = React.useState(false);
  const now = useNow(15_000);
  const alreadyDone = s.status === "done";

  // The coach's own lines: free, instant, and they make the lesson feel accompanied.
  const [msgs, setMsgs] = React.useState<CoachMsg[]>(() => [
    {
      id: "hello",
      role: "coach",
      local: true,
      text: t("Let's go. First: {step}. {tip}", { step: steps[0]!.title, tip: steps[0]!.tip ?? "" }).trim(),
    },
  ]);
  const say = React.useCallback((text: string) => setMsgs((m) => [...m, { id: `l-${Date.now()}-${m.length}`, role: "coach", local: true, text }]), []);

  // The coach's answers and a saved note also float up beside the timer.
  const [cueEvent, setCueEvent] = React.useState<CueEvent | null>(null);
  const floated = React.useRef(new Set<string>());
  React.useEffect(() => {
    const m = msgs[msgs.length - 1];
    if (!m || m.role !== "coach" || m.local || m.pending || !m.text || floated.current.has(m.id)) return;
    floated.current.add(m.id);
    const line = m.text.replace(/\*\*/g, "").split(/(?<=[.!?])\s/)[0]!.slice(0, 140);
    const id = setTimeout(() => setCueEvent({ n: Date.now(), text: line, kind: "coach" }), 0);
    return () => clearTimeout(id);
  }, [msgs]);
  const noted = React.useRef(false);
  React.useEffect(() => {
    if (noted.current || note.trim().length < 3 || note === s.note) return;
    const id = setTimeout(() => {
      noted.current = true;
      setCueEvent({ n: Date.now(), text: t("Noted. I'll bring this up next time."), kind: "note" });
    }, 2500);
    return () => clearTimeout(id);
  }, [note, s.note, t]);

  // Resume where they left off (after a reload, or coming back from practising away from the screen).
  React.useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storeKey);
        if (raw && !alreadyDone) {
          const v = JSON.parse(raw) as Saved;
          if (v.done?.length === steps.length) {
            setIndex(Math.min(v.index, steps.length - 1));
            setLeft(v.left);
            setElapsed(v.elapsed);
            setDone(v.done);
            if (v.note) setNote(v.note);
            setAwayAt(v.awayAt);
          }
        }
      } catch {
        /* nothing saved */
      }
      setRestored(true);
    }, 0);
    return () => clearTimeout(id);
  }, [storeKey, steps.length, alreadyDone]);
  React.useEffect(() => {
    if (!restored || finished) return;
    const v: Saved = { index, left, elapsed, done, note, awayAt };
    localStorage.setItem(storeKey, JSON.stringify(v));
  }, [restored, finished, index, left, elapsed, done, note, awayAt, storeKey]);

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

  // A line from the coach whenever a new step begins, and at the halfway mark.
  const lastIndex = React.useRef(0);
  React.useEffect(() => {
    if (index === lastIndex.current) return;
    lastIndex.current = index;
    const st = steps[index]!;
    const id = setTimeout(() => {
      say(index === steps.length - 1 ? t("Last step: {step}. Finish strong.", { step: st.title }) : t("Step {n}: {step}. {tip}", { n: index + 1, step: st.title, tip: st.tip ?? "" }).trim());
    }, 0);
    return () => clearTimeout(id);
  }, [index, steps, say, t]);
  const half = React.useRef(false);
  const totalSecs = React.useMemo(() => steps.reduce((a, x) => a + x.minutes * 60, 0), [steps]);
  React.useEffect(() => {
    if (half.current || elapsed < totalSecs / 2 || totalSecs < 240) return;
    half.current = true;
    const id = setTimeout(() => say(t("Halfway: {m} minutes of real practice. Keep the quality high.", { m: Math.round(elapsed / 60) })), 0);
    return () => clearTimeout(id);
  }, [elapsed, totalSecs, say, t]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const step = steps[index]!;
  const last = index === steps.length - 1;
  const total = steps[index]!.minutes * 60;
  const progress = 1 - left / Math.max(1, total);
  const overall = (done.filter(Boolean).length + (done[index] ? 0 : progress)) / steps.length;
  const awaySecs = awayAt && now ? Math.max(0, Math.round((now - awayAt) / 1000)) : 0;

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
    // Time away from the screen counts, within reason (up to twice the planned length).
    const focus = Math.max(60, Math.min(elapsed + awaySecs, plannedMinutes * 120));
    try {
      const r = await completeSessionAction(s.id, { focusSeconds: focus, note, minutes: quick });
      localStorage.removeItem(storeKey);
      bigCelebration();
      setFinished({ points: r?.reward.points ?? 0, level: r?.reward.level ?? 1, levelUp: r?.reward.levelUp ?? false, milestone: r?.milestone ?? null, offline: false });
      router.refresh();
    } catch {
      if (!navigator.onLine) {
        // No connection: the practice still counts. It is kept on this device and sent when the app is online.
        queueCompletion({ id: s.id, focusSeconds: focus, note, minutes: quick });
        localStorage.removeItem(storeKey);
        bigCelebration();
        setFinished({ points: 0, level: 0, levelUp: false, milestone: null, offline: true });
      } else toast.error(t("Could not save. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const goAway = () => {
    setRunning(false);
    setAwayAt(Date.now());
  };
  const comeBack = () => {
    setElapsed((e) => e + awaySecs);
    setAwayAt(null);
  };

  // A metronome only makes sense for music; other hobbies get a quick tip instead.
  const musical = /guitar|piano|drum|ukulele|violin|cello|bass|sing|vocal|music|гитар|пианин|фортепиан|барабан|укулеле|скрипк|пени|вокал|музык/i.test(row.g.hobby);
  const suggestions = [t("Check my technique for this step"), musical ? t("Show me a metronome") : t("Give me one quick tip"), t("I'm losing focus, help")];
  const panel = (which: Tab) => {
    if (which === "coach")
      return (
        <CoachPanel
          sessionId={s.id}
          step={index}
          elapsed={elapsed}
          color={row.g.color}
          msgs={msgs}
          setMsgs={setMsgs}
          suggestions={suggestions}
          ask={askCoach}
          claimAsk={claimAsk}
          onVisual={() => {
            setTab("coach");
          }}
        />
      );
    if (which === "steps")
      return (
        <div className="h-full space-y-1 overflow-y-auto">
          {steps.map((st, i) => (
            <button key={i} onClick={() => goTo(i)} className={cn("flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition", i === index ? "bg-white/10" : "hover:bg-white/5")}>
              <CheckBurst checked={done[i] ?? false} color={row.g.color} size={22} />
              <span className="min-w-0 flex-1">
                <span className={cn("block break-words text-[14px]", done[i] ? "text-white/40 line-through" : "text-white/90")}>{st.title}</span>
                {st.tip && i === index && <span className="mt-0.5 block text-[12px] text-white/50">{st.tip}</span>}
              </span>
              <span className="tabular text-[12px] text-white/40">{st.minutes}′</span>
            </button>
          ))}
        </div>
      );
    if (which === "tutorials") {
      // This lesson's own tutorials first, then the goal's checked library grouped by level. Nothing invented.
      const groups = (["Beginner", "Intermediate", "Advanced", "Any level"] as const)
        .map((lvl) => ({ lvl, items: library.filter((x) => levelOfWeek(x.week, weeks) === lvl) }))
        .filter((g) => g.items.length);
      const link = (r: { title: string; url: string; kind?: string; source?: string }, k: string) => {
        const vid = youtubeId(r.url);
        return (
          <a key={k} href={r.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-3 rounded-2xl p-2 transition hover:bg-white/5">
            {vid ? (
              // eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnail
              <img src={`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="grid h-12 w-20 shrink-0 place-items-center rounded-lg bg-white/10">
                <BookOpen className="size-5 text-white/60" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[14px] font-medium text-white wrap-anywhere" title={r.title}>{r.title}</span>
              <span className="block truncate text-[12px] text-white/50">{resourceMeta(r, t)}</span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-white/40" />
          </a>
        );
      };
      return (
        <div className="h-full space-y-4 overflow-y-auto overflow-x-hidden" data-ai-id="lesson-tutorials">
          <section>
            <h3 className="px-2 pb-1 text-[13px] font-medium text-white/65">{t("For this session")}</h3>
            {s.resources.length ? s.resources.map((r, i) => link(r, `r${i}`)) : <p className="p-2 text-[14px] text-white/50">{t("Ask your coach for a video of this step.")}</p>}
          </section>
          {groups.map((g) => (
            <section key={g.lvl}>
              <h3 className="px-2 pb-1 text-[13px] font-medium text-white/65">{t(g.lvl)}</h3>
              {g.items.map((x, i) => link({ ...x, kind: x.kind }, `${g.lvl}${i}`))}
            </section>
          ))}
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] text-white/50">{t("How did it go? Talk or type.")}</span>
          <VoiceButton size="sm" className="bg-white/10 text-white hover:bg-white/15" onText={(x) => setNote((n) => (n ? `${n} ${x}` : x))} />
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("How did it go? Talk or type.")} className="min-h-0 flex-1 resize-none border-white/10 bg-transparent text-white placeholder:text-white/35 focus:border-white/40 focus:shadow-none" />
      </div>
    );
  };

  const TABS: { key: Tab; label: string; icon: typeof Sparkles }[] = [
    { key: "coach", label: t("Coach"), icon: Sparkles },
    { key: "steps", label: t("Steps"), icon: ListChecks },
    { key: "tutorials", label: t("Videos"), icon: BookOpen },
    { key: "notes", label: t("Notes"), icon: NotebookPen },
  ];

  return (
    <div className="dark relative flex h-dvh flex-col overflow-hidden bg-[#070707] text-white">
      <motion.div
        className="pointer-events-none absolute left-1/2 top-[38%] size-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px]"
        style={{ background: row.g.color }}
        animate={{ opacity: running ? [0.22, 0.38, 0.22] : 0.16, scale: running ? [1, 1.08, 1] : 1 }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="grain pointer-events-none absolute inset-0" />

      <header className="relative z-10 flex shrink-0 items-center justify-between px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <HobbyIcon name={row.g.hobby} value={row.g.emoji} size="md" className="border-white/10 bg-white/5 text-white" />
          <div className="min-w-0">
            <div className="truncate text-[13px] text-white/55">
              {t(row.g.hobby)}, {t("week {n}", { n: s.week })}
            </div>
            <div className="truncate text-[15px] font-semibold">{s.title}</div>
          </div>
          {quick && (
            <span aria-label={t("{n}-minute version", { n: quick })} className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-medium text-white/85">
              <Timer className="size-3.5" aria-hidden />
              <span className="sm:hidden" aria-hidden>{quick}′</span>
              <span className="hidden sm:inline" aria-hidden>{t("{n}-minute version", { n: quick })}</span>
            </span>
          )}
        </div>
        <Button asChild variant="ghost" size="icon" className="text-white/70 hover:bg-white/10 hover:text-white">
          <Link href="/today" aria-label={t("Close session")}>
            <X />
          </Link>
        </Button>
      </header>

      <div className="relative z-10 mx-4 h-1 shrink-0 overflow-hidden rounded-full bg-white/10 sm:mx-8">
        <motion.div className="h-full rounded-full" style={{ background: row.g.color }} animate={{ width: `${(finished ? 1 : overall) * 100}%` }} transition={{ duration: 0.5 }} />
      </div>
      {!finished && !alreadyDone && (
        <ol className="relative z-10 mx-4 mt-2 flex shrink-0 gap-1 text-[13px] font-medium sm:mx-8" aria-label={t("Session steps")}>
          {PHASES.map((p) => {
            const here = phases[index] === p.key;
            const past = phases.some((ph, i) => ph === p.key && (done[i] ?? false)) && !here;
            return (
              <li key={p.key} aria-current={here ? "step" : undefined} className={cn("flex-1 truncate text-center transition-colors", here ? "text-white" : past ? "text-white/65" : "text-white/50")}>
                {past && <Check className="mr-1 inline size-3 -translate-y-px" aria-hidden />}
                {t(p.label)}
              </li>
            );
          })}
        </ol>
      )}

      <AnimatePresence mode="wait">
        {finished || alreadyDone ? (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease }} className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
            <motion.div initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="orb grid size-24 place-items-center rounded-full sm:size-28">
              <Check className="size-11 text-white" strokeWidth={3} />
            </motion.div>
            <h1 className="mt-7 text-[40px] font-bold leading-none tracking-[-0.04em] text-white sm:text-[44px]">{t("Session done.")}</h1>
            <p className="mt-3 text-[17px] text-white/70">
              {finished ? focusedLine(Math.max(1, Math.round((elapsed + awaySecs) / 60)), lang) : t("This session is already done.")}
            </p>
            {finished?.offline && <p className="mt-2 text-[14px] text-white/60">{t("You are offline. It is saved on this device and syncs when you are back online.")}</p>}
            {finished && !finished.offline && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="mt-7 flex flex-wrap justify-center gap-3">
                <span className="rounded-full bg-white/10 px-4 py-2 text-[15px] font-semibold">+{finished.points} XP</span>
                {finished.levelUp && (
                  <span className="rounded-full bg-accent px-4 py-2 text-[15px] font-semibold text-on-accent">
                    {t("Level")} {finished.level}!
                  </span>
                )}
                {finished.milestone && (
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[15px]">
                    <Flag className="size-4" aria-hidden /> {t("Milestone:")} {finished.milestone}
                  </span>
                )}
              </motion.div>
            )}
            <div className="mt-9 flex gap-3">
              <Button asChild variant="accent" size="lg">
                <Link href="/today">
                  {t("Back to today")} <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" className="bg-white/10 text-white hover:bg-white/15">
                <Link href="/stats">{t("See progress")}</Link>
              </Button>
            </div>
          </motion.div>
        ) : awayAt ? (
          <motion.div key="away" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
            <motion.span animate={{ y: [0, -8, 0] }} transition={{ duration: 2.4, repeat: Infinity }}>
              <HobbyIcon name={row.g.hobby} value={row.g.emoji} size="xl" className="border-white/10 bg-white/5 text-white" />
            </motion.span>
            <h1 className="mt-4 text-[32px] font-bold leading-tight tracking-[-0.03em] sm:text-[40px]">{t("Go practise. Your place is saved.")}</h1>
            <p className="mx-auto mt-3 max-w-md text-[16px] text-white/65">
              {t("Close the app if you like. When you are done, come back here and mark it done.")}
            </p>
            <div className="mt-6 rounded-full bg-white/10 px-4 py-2 text-[15px] tabular" suppressHydrationWarning>
              {t("Away for {m} min", { m: Math.round(awaySecs / 60) })}
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button variant="accent" size="xl" loading={saving} onClick={finish}>
                <Check /> {t("I'm done: mark it done")}
              </Button>
              <Button size="xl" className="bg-white/10 text-white hover:bg-white/15" onClick={comeBack}>
                {t("Back to the timer")}
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="lesson" className="relative z-10 flex min-h-0 flex-1 gap-6 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 lg:pb-6">
            {/* Stage: the step, the timer, the controls — always fits the screen */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div key={index} initial={{ opacity: 0, y: 14, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -10, filter: "blur(8px)" }} transition={{ duration: 0.4, ease }} className="shrink-0 text-center">
                  <div className="text-[14px] font-medium text-white/65">
                    <span className="text-white/80">{t(PHASES.find((p) => p.key === phases[index])!.label)}</span>, {t("step {n} of {total}", { n: index + 1, total: steps.length })}
                  </div>
                  <h1 className="mx-auto mt-2 max-w-2xl text-[clamp(24px,4.2dvh,46px)] font-bold leading-[1.05] tracking-[-0.035em] break-words">{step.title}</h1>
                  {step.tip && <p className="mx-auto mt-2 line-clamp-2 max-w-xl text-[clamp(14px,2dvh,17px)] leading-relaxed text-white/65 [@media(max-height:740px)]:hidden">{step.tip}</p>}
                </motion.div>
              </AnimatePresence>
              {/* The timer, with the coach's live comments appearing around it */}
              <div data-ai-id="timer-stage" className="relative my-[clamp(2px,1dvh,16px)] w-full max-w-[760px] shrink-0 py-[clamp(22px,4.6dvh,52px)] max-lg:[@media(min-height:780px)]:py-[8.4dvh]">
              <div className="relative mx-auto grid aspect-square w-[min(64vw,27dvh,300px)] shrink-0 [@media(max-height:640px)]:w-[min(64vw,22dvh,300px)] place-items-center lg:w-[min(64vw,38dvh,300px)]">
                <svg viewBox="0 0 300 300" className="absolute inset-0 size-full -rotate-90">
                  <circle cx="150" cy="150" r="140" stroke="rgb(255 255 255 / 8%)" strokeWidth="10" fill="none" />
                  <motion.circle cx="150" cy="150" r="140" stroke={row.g.color} strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={2 * Math.PI * 140} animate={{ strokeDashoffset: 2 * Math.PI * 140 * (1 - progress) }} transition={{ duration: 0.9, ease: "linear" }} />
                </svg>
                <div className="relative text-center">
                  <div className="tabular text-[clamp(40px,7.5dvh,64px)] font-bold leading-none tracking-[-0.04em]">{fmt(left)}</div>
                  <div className="mt-2 text-[13px] text-white/65 [@media(max-height:640px)]:hidden">{running ? t("Focus. Space to pause.") : t("Press play when ready")}</div>
                </div>
              </div>
              <LiveComments insights={insights} hobby={row.g.hobby} phase={phases[index]!} step={index} tip={step.tip} left={left} total={total} running={running} started={elapsed > 0} color={row.g.color} lang={lang} event={cueEvent} onAsk={askAbout} />
              </div>

              {/* One thing at a time: play until the last step, then finish. */}
              <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
                <motion.button whileTap={{ scale: 0.92 }} onClick={() => setRunning((r) => !r)} className="grid size-16 place-items-center rounded-full bg-white text-black shadow-[0_10px_40px_-10px_rgb(255_255_255/50%)]" aria-label={running ? t("Pause") : t("Play")}>
                  {running ? <Pause className="size-7 fill-current" /> : <Play className="ml-1 size-7 fill-current" />}
                </motion.button>
                {last ? (
                  <Button variant="accent" size="xl" loading={saving} onClick={finish} data-ai-id="finish-session">
                    <Check /> {t("Finish session")}
                  </Button>
                ) : (
                  <Button size="xl" className="bg-white/10 text-white hover:bg-white/15" onClick={nextStep}>
                    <SkipForward /> {t("Next step")}
                  </Button>
                )}
              </div>

              <div className="mt-[clamp(8px,2dvh,24px)] flex shrink-0 items-center justify-center gap-1">
                <Button variant="ghost" className="text-white/70 hover:bg-white/10 hover:text-white" onClick={goAway}>
                  <Footprints /> {t("Practise without the screen")}
                </Button>
                {!last && elapsed >= 60 && (
                  <Button variant="ghost" className="text-white/70 hover:bg-white/10 hover:text-white" loading={saving} onClick={finish} data-ai-id="finish-session">
                    {t("Finish now")}
                  </Button>
                )}
              </div>

              {/* Phones: the panels open as a drawer */}
              <div className="mt-[clamp(8px,2dvh,16px)] flex shrink-0 gap-1.5 lg:hidden">
                {TABS.map((x) => (
                  <button
                    key={x.key}
                    onClick={() => {
                      setTab(x.key);
                      setDrawer(true);
                    }}
                    className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-[clamp(0.55rem,2.9vw,0.875rem)] py-2.5 text-[13px] font-medium text-white/85"
                  >
                    <x.icon className="size-3.5" /> {x.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Desktop: the coach and the lesson's panels beside the stage */}
            <aside className="hidden min-h-0 w-[400px] shrink-0 flex-col rounded-[24px] border border-white/10 bg-white/[0.04] p-3 backdrop-blur lg:flex">
              <div className="mb-3 flex shrink-0 gap-1 rounded-full bg-white/[0.06] p-1">
                {TABS.map((x) => (
                  <button key={x.key} onClick={() => setTab(x.key)} className={cn("relative flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full text-[12px] font-medium transition-colors", tab === x.key ? "text-black" : "text-white/60 hover:text-white")}>
                    {tab === x.key && <motion.span layoutId="lesson-tab" className="absolute inset-0 rounded-full bg-white" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                    <x.icon className="relative size-3.5" />
                    <span className="relative">{x.label}</span>
                  </button>
                ))}
              </div>
              <div className="min-h-0 flex-1 px-1">{panel(tab)}</div>
            </aside>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div key="shade" className="fixed inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.div
              key="drawer"
              className="fixed inset-x-0 bottom-0 z-50 flex h-[78dvh] flex-col rounded-t-[28px] border-t border-white/10 bg-[#121212] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => info.offset.y > 120 && setDrawer(false)}
            >
              <div className="-mx-4 -mt-2 flex shrink-0 touch-none justify-center pb-2 pt-3" onPointerDown={(e) => dragControls.start(e)}>
                <div className="h-1.5 w-10 rounded-full bg-white/25" />
              </div>
              <div className="mb-3 flex shrink-0 gap-1 rounded-full bg-white/[0.06] p-1">
                {TABS.map((x) => (
                  <button key={x.key} onClick={() => setTab(x.key)} className={cn("flex h-8 flex-1 items-center justify-center gap-1 rounded-full text-[12px] font-medium", tab === x.key ? "bg-white text-black" : "text-white/60")}>
                    <x.icon className="size-3.5" /> {x.label}
                  </button>
                ))}
              </div>
              <div className="min-h-0 flex-1">{panel(tab)}</div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

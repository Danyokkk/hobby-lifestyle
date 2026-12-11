"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Lightbulb, Moon, Pencil, Plus, Sparkles, Sun, Sunrise, Wand2 } from "lucide-react";
import { HOBBIES, LEVELS } from "@hobby/config";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/primitives";
import { VoiceButton } from "@/components/voice/voice-button";
import { bigCelebration } from "@/lib/celebrate";
import { addDays, cn, DAY_NAMES, isoDate } from "@/lib/utils";
import { ease } from "@/lib/motion";
import { spotlight, takeWizardFill, type WizardFill } from "@/components/guide/bus";
import { quickGoalCheck, reasonText, type GoalCheck } from "@/lib/goal-check";
import { HobbyIcon } from "@/components/ui/hobby-icon";

/** Asks the server whether this is a hobby (and a goal) worth a plan. Never blocks when the check itself fails. */
async function askGoalCheck(hobby: string, target?: string): Promise<GoalCheck | null> {
  const quick = quickGoalCheck(hobby, target);
  if (quick.verdict === "invalid") return quick;
  try {
    const r = await fetch("/api/goal-check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hobby, target }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return null;
    return (await r.json()) as GoalCheck;
  } catch {
    return null;
  }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type Slot = { day: number; start: string; end: string };
const PARTS = [
  { key: "morning", label: "Morning", start: "07:00", end: "09:00", icon: Sunrise },
  { key: "midday", label: "Midday", start: "12:00", end: "14:00", icon: Sun },
  { key: "evening", label: "Evening", start: "18:30", end: "21:00", icon: Moon },
] as const;

type WeekView = {
  week: number;
  milestone: { title: string; detail: string };
  sessions: { title: string; detail: string; steps: { title: string; minutes: number }[] }[];
};

const STEPS = ["Hobby", "Goal", "Level", "Time", "Plan"] as const;

export function NewGoalWizard({ firstName, firstTime, google = false }: { firstName: string; firstTime: boolean; google?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [dir, setDir] = React.useState(1);
  const [hobby, setHobby] = React.useState("");
  const [ownOpen, setOwnOpen] = React.useState(false);
  const [own, setOwn] = React.useState("");
  const [target, setTarget] = React.useState("");
  const [level, setLevel] = React.useState("");
  const [deadline, setDeadline] = React.useState("");
  const [minutes, setMinutes] = React.useState<number | null>(null);
  const [perWeek, setPerWeek] = React.useState<number | null>(null);
  const [free, setFree] = React.useState<Set<string>>(new Set());

  const chosenHobby = ownOpen ? own.trim() : hobby;
  const canNext = [
    chosenHobby.length > 0 && chosenHobby.length <= 32,
    target.trim().length >= 3,
    level !== "" && deadline > isoDate(),
    minutes !== null && perWeek !== null,
    true,
  ][step];

  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
    setCheck(null);
  };

  // The goal check: random letters, "not a hobby" or a goal for another hobby stop here, with a reason and ideas.
  const [checking, setChecking] = React.useState(false);
  const [check, setCheck] = React.useState<GoalCheck | null>(null);
  const passed = React.useRef(new Set<string>());
  const next = async (opts: { anyway?: boolean } = {}) => {
    if (!canNext || checking) return;
    const needs = step === 1 || (step === 0 && ownOpen);
    if (!needs) return go(step + 1);
    const key = step === 0 ? `h\u0000${chosenHobby}` : `g\u0000${chosenHobby}\u0000${target.trim()}`;
    if (opts.anyway) passed.current.add(key);
    if (passed.current.has(key)) return go(step + 1);
    setChecking(true);
    const r = await askGoalCheck(chosenHobby, step === 1 ? target.trim() : undefined);
    setChecking(false);
    if (!r || r.verdict === "ok") {
      passed.current.add(key);
      return go(step + 1);
    }
    setCheck(r);
  };

  const slots: Slot[] = [...free].map((k) => {
    const [d, part] = k.split(":");
    const p = PARTS.find((x) => x.key === part)!;
    return { day: Number(d), start: p.start, end: p.end };
  });

  // The assistant's autopilot: fills every step on screen, highlighting each choice, then builds the plan.
  const [auto, setAuto] = React.useState(false);
  // A plan the assistant built opens by itself when it is ready.
  const [autoBuilt, setAutoBuilt] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const type = async (set: (v: string) => void, text: string) => {
      const per = Math.max(12, Math.min(40, 1100 / Math.max(1, text.length)));
      for (let i = 1; i <= text.length && !cancelled; i++) {
        set(text.slice(0, i));
        await wait(per);
      }
    };
    const run = async (f: WizardFill) => {
      setAuto(true);
      const to = (n: number) => {
        setDir(1);
        setStep(n);
      };
      to(0);
      await wait(450);
      const known = HOBBIES.find((h) => h.name.toLowerCase() === f.hobby.toLowerCase());
      if (known) {
        spotlight(`hobby-${slug(known.name)}`, t("Picking {hobby}", { hobby: t(known.name) }));
        await wait(800);
        setOwnOpen(false);
        setHobby(known.name);
      } else {
        spotlight("own-hobby", t("Your own hobby: {hobby}", { hobby: f.hobby }));
        await wait(800);
        setOwnOpen(true);
        await wait(250);
        await type(setOwn, f.hobby);
      }
      await wait(650);
      if (cancelled) return;
      to(1);
      await wait(550);
      spotlight("goal-target", t("Your goal, in your words"));
      await type(setTarget, f.target);
      await wait(650);
      if (cancelled) return;
      to(2);
      await wait(550);
      spotlight(`level-${slug(f.level)}`, t(f.level));
      await wait(700);
      setLevel(f.level);
      await wait(450);
      const preset = f.weeks === 4 ? 27 : f.weeks === 8 ? 55 : f.weeks === 12 || f.weeks === 13 ? 89 : 0;
      spotlight(preset ? `deadline-${preset}` : "deadline-date", t("By when: {n} weeks", { n: f.weeks }));
      await wait(700);
      setDeadline(addDays(isoDate(), preset || f.weeks * 7 - 1));
      await wait(650);
      if (cancelled) return;
      to(3);
      await wait(550);
      spotlight(`minutes-${f.minutes}`, t("{n} minutes a session", { n: f.minutes }));
      await wait(650);
      setMinutes(f.minutes);
      spotlight(`per-week-${f.perWeek}`, t("{n} times a week", { n: f.perWeek }));
      await wait(650);
      setPerWeek(f.perWeek);
      // Keep the free times they already had; otherwise evenings that fit the rhythm (changeable any time).
      setFree((prev) => (prev.size ? prev : new Set([0, 2, 4, 1, 3, 5, 6].slice(0, f.perWeek).map((d) => `${d}:evening`))));
      spotlight("free-grid", t("Evenings to start with; you can change them any time"));
      await wait(1100);
      if (cancelled) return;
      spotlight("build-plan", t("Building your plan"));
      await wait(800);
      spotlight(null);
      setAutoBuilt(true);
      if (f.build) to(4);
      setAuto(false);
    };
    // Taken a tick later, so a mount that is immediately undone (React's development double mount) leaves it for the real one.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const f = takeWizardFill();
        if (f) void run(f);
      }, 0);
    };
    check();
    window.addEventListener("hobby:wizard-fill", check);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      spotlight(null);
      window.removeEventListener("hobby:wizard-fill", check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once; reads only setters and t
  }, []);

  // Enter continues from any field (Shift+Enter keeps a new line in the goal box).
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || step >= 4) return;
    if (!(e.target as HTMLElement).matches("input, textarea")) return;
    e.preventDefault();
    void next();
  };

  const payload = React.useMemo(
    () => ({ hobby: chosenHobby, target: target.trim(), level, deadline, minutes: minutes ?? 30, perWeek: perWeek ?? 3, freeSlots: slots }),
    // slots is derived from `free`; a new object only when an answer really changes, so the plan is requested once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chosenHobby, target, level, deadline, minutes, perWeek, free],
  );

  return (
    <div className="mx-auto max-w-3xl" onKeyDown={onEnter}>
      <div className="mb-8">
        <div className="eyebrow mb-2">{firstTime ? `Welcome${firstName ? `, ${firstName}` : ""}` : t("New goal")}</div>
        <h1 className="title">{t(["What do you want to learn?", "What is the goal?", "Where are you starting?", "When can you practise?", "Your plan"][step]!)}</h1>
        <div className="mt-6 flex gap-2">
          {STEPS.map((s, i) => (
            <div key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash">
              <motion.div className="h-full bg-accent" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4, ease }} />
            </div>
          ))}
        </div>
      </div>

      <div className="relative min-h-[420px]">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40, filter: "blur(6px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: dir * -40, filter: "blur(6px)" }}
            transition={{ duration: 0.32, ease }}
          >
            {step === 0 && (
              <div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                  {HOBBIES.map((h, i) => {
                    const active = !ownOpen && hobby === h.name;
                    return (
                      <motion.button
                        key={h.name}
                        type="button"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.03 }}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.96 }}
                        data-guide={`hobby-${slug(h.name)}`}
                        onClick={() => {
                          setOwnOpen(false);
                          setHobby(h.name);
                        }}
                        className={cn(
                          "relative flex flex-col items-center gap-2 rounded-[20px] border p-4 transition-colors",
                          active ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-line-strong",
                        )}
                      >
                        <motion.span animate={active ? { scale: [1, 1.12, 1] } : {}} transition={{ duration: 0.4 }}>
                          <HobbyIcon value={h.icon} size="lg" className={active ? "border-on-ink/20 bg-on-ink/10 text-on-ink" : undefined} />
                        </motion.span>
                        <span className="text-[14px] font-medium">{t(h.name)}</span>
                      </motion.button>
                    );
                  })}
                </div>
                <div className="mt-4">
                  {ownOpen ? (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2">
                      <Input
                        autoFocus
                        data-guide="own-hobby"
                        value={own}
                        maxLength={32}
                        aria-invalid={check?.verdict === "invalid" || undefined}
                        onChange={(e) => {
                          setOwn(e.target.value);
                          setCheck(null);
                        }}
                        placeholder={t("Name your hobby (e.g. any skill you want)")}
                      />
                      <Button variant="ghost" onClick={() => setOwnOpen(false)}>
                        {t("Cancel")}</Button>
                    </motion.div>
                  ) : (
                    <Button variant="outline" data-guide="own-hobby" onClick={() => setOwnOpen(true)}>
                      <Plus /> {t("Your own hobby")}</Button>
                  )}
                </div>
                {ownOpen && check && <CheckNotice check={check} onAnyway={() => void next({ anyway: true })} />}
              </div>
            )}

            {step === 1 && (
              <div>
                <p className="mb-4 text-muted">
                  {t("Say it the way you would tell a friend. Your coach turns it into weekly milestones and lessons.")}</p>
                <div className="relative">
                  <Textarea
                    autoFocus
                    data-guide="goal-target"
                    value={target}
                    aria-invalid={check?.verdict === "invalid" || undefined}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setCheck(null);
                    }}
                    maxLength={200}
                    className="min-h-32 pr-16 text-[18px]"
                    placeholder={t("Write your own goal")}
                  />
                  <div className="absolute bottom-3 right-3">
                    <VoiceButton
                      size="lg"
                      onInterim={(t) => setTarget(t)}
                      onText={(t) => {
                        setTarget(t);
                        setCheck(null);
                      }}
                    />
                  </div>
                </div>
                {check ? (
                  <CheckNotice
                    check={check}
                    onPick={(s) => {
                      setTarget(s);
                      setCheck(null);
                    }}
                    onAnyway={() => void next({ anyway: true })}
                  />
                ) : (
                  <p className="mt-2 text-[13px] text-faint">{t("Tip: press the mic and just talk.")}</p>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-8">
                <div className="grid gap-3 sm:grid-cols-2">
                  {LEVELS.map((l, i) => (
                    <motion.button
                      key={l}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      data-guide={`level-${slug(l)}`}
                      onClick={() => setLevel(l)}
                      className={cn(
                        "flex items-center gap-3 rounded-[20px] border p-4 text-left transition-colors",
                        level === l ? "border-ink bg-ink text-on-ink" : "border-line hover:border-line-strong",
                      )}
                    >
                      <span className="flex h-5 items-end gap-0.5">
                        {[0, 1, 2, 3].map((b) => (
                          <span key={b} className={cn("w-1.5 rounded-full", b <= i ? (level === l ? "bg-accent" : "bg-ink") : "bg-line-strong")} style={{ height: 8 + b * 4 }} />
                        ))}
                      </span>
                      <span className="font-medium">{t(l)}</span>
                    </motion.button>
                  ))}
                </div>
                <div>
                  <div className="mb-3 text-[15px] font-medium text-ink">{t("By when?")}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      ["4 weeks", 27],
                      ["8 weeks", 55],
                      ["3 months", 89],
                    ].map(([label, d]) => {
                      const value = addDays(isoDate(), d as number);
                      return (
                        <button
                          key={label}
                          type="button"
                          data-guide={`deadline-${d}`}
                          onClick={() => setDeadline(value)}
                          className={cn(
                            "h-10 rounded-full border px-4 text-[14px] transition",
                            deadline === value ? "border-ink bg-ink text-on-ink" : "border-line-strong hover:border-ink",
                          )}
                        >
                          {t(label as string)}
                        </button>
                      );
                    })}
                    <Input type="date" data-guide="deadline-date" min={addDays(isoDate(), 1)} value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-10 w-auto" />
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-8">
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <div className="mb-3 text-[15px] font-medium text-ink">{t("Minutes per session")}</div>
                    <div className="flex flex-wrap gap-2">
                      {[15, 20, 30, 45, 60, 90].map((m) => (
                        <button key={m} type="button" data-guide={`minutes-${m}`} onClick={() => setMinutes(m)} className={cn("h-10 min-w-14 rounded-full border px-3 text-[14px] tabular transition", minutes === m ? "border-ink bg-ink text-on-ink" : "border-line-strong hover:border-ink")}>
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-3 text-[15px] font-medium text-ink">{t("Sessions per week")}</div>
                    <div className="flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <button key={n} type="button" data-guide={`per-week-${n}`} onClick={() => setPerWeek(n)} className={cn("size-10 rounded-full border text-[14px] tabular transition", perWeek === n ? "border-ink bg-ink text-on-ink" : "border-line-strong hover:border-ink")}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[15px] font-medium text-ink">{t("When are you usually free?")}</div>
                  <p className="mb-3 text-[13px] text-muted">{t("Tap the times that work. Sessions go there, and into Google Calendar if it is connected.")}</p>
                  {google && (
                    <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-green-bg px-3 py-1 text-[12px] font-medium text-green">
                      <Check className="size-3.5" /> {t("Google Calendar is connected: lessons avoid your meetings and classes.")}
                    </p>
                  )}
                  <div className="overflow-x-auto" data-guide="free-grid">
                    <div className="grid min-w-[560px] grid-cols-[90px_repeat(7,1fr)] gap-1.5">
                      <div />
                      {DAY_NAMES.map((d) => (
                        <div key={d} className="pb-1 text-center text-[12px] font-medium text-muted">
                          {t(d)}
                        </div>
                      ))}
                      {PARTS.map((p) => (
                        <React.Fragment key={p.key}>
                          <div className="flex items-center gap-1.5 text-[13px] text-body">
                            <p.icon className="size-4 text-muted" aria-hidden />
                            {t(p.label)}
                          </div>
                          {DAY_NAMES.map((_, d) => {
                            const k = `${d}:${p.key}`;
                            const on = free.has(k);
                            return (
                              <motion.button
                                key={k}
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() =>
                                  setFree((s) => {
                                    const n = new Set(s);
                                    if (n.has(k)) n.delete(k);
                                    else n.add(k);
                                    return n;
                                  })
                                }
                                className={cn("h-11 rounded-xl border transition-colors", on ? "border-accent bg-accent" : "border-line bg-surface-2 hover:border-line-strong")}
                                aria-label={`${t(DAY_NAMES[d]!)} ${t(p.label)}`}
                              >
                                {on && <Check className="mx-auto size-4 text-white" />}
                              </motion.button>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <Generate payload={payload} auto={autoBuilt} onDone={(goalId) => router.push(`/goals/${goalId}?new=1`)} onEdit={() => go(1)} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {step < 4 && (
        <div className="mt-8 flex items-center justify-between border-t border-line pt-6">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
            <ArrowLeft /> {t("Back")}</Button>
          <Button
            variant={step === 3 ? "accent" : "primary"}
            size="lg"
            disabled={!canNext || auto}
            loading={checking}
            data-guide={step === 3 ? "build-plan" : "wizard-next"}
            onClick={() => void next()}
          >
            {checking ? (
              t("Checking…")
            ) : step === 3 ? (
              <>
                <Wand2 /> {t("Build my plan")}</>
            ) : (
              <>
                {t("Continue")}{" "}<ArrowRight />
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

function Generate({
  payload,
  onDone,
  onEdit,
  auto = false,
}: {
  payload: { hobby: string; target: string; level: string; deadline: string; minutes: number; perWeek: number; freeSlots: Slot[] };
  onDone: (goalId: string) => void;
  onEdit: () => void;
  auto?: boolean;
}) {
  const t = useT();
  const [summary, setSummary] = React.useState("");
  const [weeks, setWeeks] = React.useState<WeekView[]>([]);
  const [outline, setOutline] = React.useState<{ week: number; title: string }[]>([]);
  const [status, setStatus] = React.useState("Reading your goal");
  const [saved, setSaved] = React.useState<{ goalId: string; sessions: number; weeks: number; ms: number } | null>(null);
  // Built by the assistant: point at the result, then open it.
  const doneRef = React.useRef(onDone);
  React.useEffect(() => {
    doneRef.current = onDone;
  });
  React.useEffect(() => {
    if (!auto || !saved) return;
    spotlight("open-plan", t("Your plan is ready. Opening it…"));
    const id = setTimeout(() => {
      spotlight(null);
      doneRef.current(saved.goalId);
    }, 1800);
    return () => clearTimeout(id);
  }, [auto, saved, t]);
  const [error, setError] = React.useState("");
  const [fallback, setFallback] = React.useState(false);
  React.useEffect(() => {
    // Runs once in production; in development React runs it twice and the first request is aborted.
    const ctrl = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/plan", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...payload, useAi: true }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          setError(j.error ?? "Could not build the plan.");
          return;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i);
            buf = buf.slice(i + 1);
            if (!line.trim()) continue;
            const ev = JSON.parse(line) as { type: string; text?: string; title?: string; week?: WeekView | number; message?: string; goalId?: string; sessions?: number; weeks?: number; ms?: number };
            if (ev.type === "status") setStatus(ev.text ?? "");
            if (ev.type === "summary") setSummary(ev.text ?? "");
            if (ev.type === "milestone" && typeof ev.week === "number") {
              const m = { week: ev.week, title: ev.title ?? "" };
              setStatus("Outline ready: writing the lessons");
              setOutline((o) => [...o.filter((x) => x.week !== m.week), m].sort((a, b) => a.week - b.week));
            }
            if (ev.type === "week" && ev.week && typeof ev.week === "object") {
              const wk = ev.week;
              setWeeks((w) => [...w.filter((x) => x.week !== wk.week), wk].sort((a, b) => a.week - b.week));
            }
            if (ev.type === "fallback") setFallback(true);
            if (ev.type === "error") setError(ev.message ?? "Could not build the plan.");
            if (ev.type === "saved" && ev.goalId) {
              setSaved({ goalId: ev.goalId, sessions: ev.sessions ?? 0, weeks: ev.weeks ?? 0, ms: ev.ms ?? 0 });
              bigCelebration();
            }
          }
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError(t("The connection dropped. Try again."));
      }
    })();
    return () => ctrl.abort();
  }, [payload, t]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 rounded-[24px] border border-line bg-surface p-5 sm:flex-nowrap">
        <motion.div
          className="orb relative grid size-14 shrink-0 place-items-center rounded-full"
          animate={saved ? { scale: [1, 1.15, 1] } : { scale: [1, 1.06, 1], rotate: [0, 8, -8, 0] }}
          transition={{ duration: saved ? 0.5 : 2.2, repeat: saved ? 0 : Infinity }}
        >
          {saved ? <Check className="size-6 text-white" /> : <Sparkles className="size-6 text-white" />}
        </motion.div>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-semibold text-ink">
            {saved ? t("Your plan is ready: {sessions} sessions over {weeks} weeks", { sessions: saved.sessions, weeks: saved.weeks }) : error ? t("Something went wrong") : `${t(status)}…`}
          </div>
          <div className="break-words text-[14px] text-muted [overflow-wrap:anywhere]">
            {saved
              ? fallback
                ? t("Built in {s} s from the built-in coach. Every session has a time, steps and tutorials.", { s: (saved.ms / 1000).toFixed(1) })
                : t("Built in {s} s by your AI coach. Every session has a time, steps and tutorials.", { s: (saved.ms / 1000).toFixed(1) })
              : error || `${payload.target} · ${t("{n}× {min} min a week", { n: payload.perWeek, min: payload.minutes })}`}
          </div>
        </div>
        {saved && (
          <Button variant="accent" data-guide="open-plan" onClick={() => onDone(saved.goalId)}>
            {t("Open my plan")}{" "}<ArrowRight />
          </Button>
        )}
        {error && !saved && (
          <Button variant="outline" onClick={onEdit}>
            <Pencil /> {t("Change my goal")}
          </Button>
        )}
      </div>

      {summary && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 text-[16px] leading-relaxed text-body">
          {summary}
        </motion.p>
      )}

      <div className="mt-5 grid gap-3">
        <AnimatePresence>
          {[...new Set([...outline.map((o) => o.week), ...weeks.map((w) => w.week)])]
            .sort((a, b) => a - b)
            .map((n) => {
              const w = weeks.find((x) => x.week === n);
              const title = w?.milestone.title ?? outline.find((o) => o.week === n)?.title ?? "";
              return (
            <motion.div
              key={n}
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.4, ease }}
              className="card flex gap-4 p-4"
            >
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-wash text-[13px] font-bold text-accent-deep">W{n}</div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-ink">{title}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {w
                    ? w.sessions.map((s, i) => (
                        <motion.span key={i} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.06 }} className="rounded-full bg-wash px-2.5 py-0.5 text-[12px] text-body">
                          {s.title}
                        </motion.span>
                      ))
                    : Array.from({ length: payload.perWeek }).map((_, i) => <span key={i} className="skeleton h-[22px] w-24 rounded-full" />)}
                </div>
              </div>
              {w && <Check className="size-4 shrink-0 self-center text-green" />}
            </motion.div>
              );
            })}
        </AnimatePresence>
        {!saved && !error &&
          Array.from({ length: Math.max(0, 2 - Math.max(weeks.length, outline.length)) }).map((_, i) => <div key={i} className="skeleton h-[76px]" />)}
      </div>
    </div>
  );
}

/** Why the goal cannot be planned yet (or could be clearer), with goals to pick instead. */
function CheckNotice({ check, onPick, onAnyway }: { check: GoalCheck; onPick?: (s: string) => void; onAnyway: () => void }) {
  const t = useT();
  const vague = check.verdict === "vague";
  const message = check.message || t(reasonText(check.reason));
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease }}
      className={cn(
        "mt-3 rounded-2xl border p-4",
        vague ? "border-amber/30 bg-amber-bg" : "border-red/30 bg-red-bg",
      )}
    >
      <div className={cn("flex items-start gap-2.5 text-[14px] font-medium", vague ? "text-amber" : "text-red")}>
        {vague ? <Lightbulb className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
        <span className="min-w-0 break-words">{message}</span>
      </div>
      {onPick && check.suggestions.length > 0 && (
        <div className="mt-3">
          <div className="mb-2 text-[12px] font-medium text-muted">{t("Try one of these:")}</div>
          <div className="flex flex-wrap gap-2">
            {check.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onPick(s)}
                className="max-w-full rounded-full border border-line-strong bg-surface px-3 py-1.5 text-left text-[13px] text-ink transition hover:border-ink"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      {vague && (
        <Button variant="ghost" size="sm" className="mt-3 -ml-2" onClick={onAnyway}>
          {t("Continue anyway")} <ArrowRight />
        </Button>
      )}
    </motion.div>
  );
}

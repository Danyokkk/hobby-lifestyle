"use client";
import { useLang, useT } from "@/lib/i18n-client";
import { goalIdeas } from "@/lib/goal-ideas";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Lightbulb, Moon, Pencil, Plus, Sparkles, Sun, Sunrise, Wand2 } from "lucide-react";
import { HOBBIES, LEVELS } from "@hobby/config";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/primitives";
import { VoiceButton } from "@/components/voice/voice-button";
import { bigCelebration } from "@/lib/celebrate";
import { addDays, cn, DAY_NAMES } from "@/lib/utils";
import { ease } from "@/lib/motion";
import { spotlight, takeWizardFill, type WizardFill } from "@/components/guide/bus";
import { quickGoalCheck, reasonText, type GoalCheck } from "@/lib/goal-check";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { useToday } from "@/lib/today-client";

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

const STEPS = ["Hobby", "Goal", "Free time", "Session"] as const;
const PLAN = STEPS.length; // the plan builds on the step after the last question

/** Their saved free time as grid keys (a saved window counts for the part of the day it starts in). */
function gridFrom(slots: Slot[]): Set<string> {
  const out = new Set<string>();
  for (const sl of slots) {
    const h = Number(sl.start.slice(0, 2));
    out.add(`${sl.day}:${h < 11 ? "morning" : h < 16 ? "midday" : "evening"}`);
  }
  return out;
}

export function NewGoalWizard({
  firstName,
  firstTime,
  google = false,
  defaults,
}: {
  firstName: string;
  firstTime: boolean;
  google?: boolean;
  defaults?: { minutes: number; freeSlots: Slot[] };
}) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const today = useToday();
  const [step, setStep] = React.useState(0);
  const [dir, setDir] = React.useState(1);
  const [hobby, setHobby] = React.useState("");
  const [ownOpen, setOwnOpen] = React.useState(false);
  const [own, setOwn] = React.useState("");
  const [target, setTarget] = React.useState("");
  // Smart defaults: every answer after the hobby is pre-filled, so each step is one tap (or a skip).
  const [level, setLevel] = React.useState<string>("Beginner");
  const [deadline, setDeadline] = React.useState(() => addDays(today, 55));
  const [free, setFree] = React.useState<Set<string>>(() => {
    const saved = gridFrom(defaults?.freeSlots ?? []);
    return saved.size ? saved : new Set(["0:evening", "2:evening", "4:evening"]);
  });
  const [minutes, setMinutes] = React.useState<number | null>(defaults?.minutes && [15, 20, 25, 30, 45, 60].includes(defaults.minutes) ? defaults.minutes : 25);
  const [perWeek, setPerWeek] = React.useState<number | null>(null);
  const [skipped, setSkipped] = React.useState(0);
  const [touchedTarget, setTouchedTarget] = React.useState(false);

  const chosenHobby = ownOpen ? own.trim() : hobby;
  const pace = perWeek ?? Math.min(7, Math.max(1, free.size || 3));
  const ideas = goalIdeas(chosenHobby, lang);
  const canNext = [
    chosenHobby.length > 0 && chosenHobby.length <= 32,
    target.trim().length >= 3 && level !== "" && deadline > today,
    true,
    minutes !== null,
    true,
  ][step];

  /** Skip: keep the smart default for this step and move on. */
  const skip = () => {
    setSkipped((n) => n + 1);
    if (step === 1 && target.trim().length < 3) setTarget(ideas[0] ?? "");
    if (step === 1) passed.current.add(`g\u0000${chosenHobby}\u0000${(target.trim().length < 3 ? ideas[0] : target.trim()) ?? ""}`);
    if (step === 2 && !free.size) setFree(new Set(["0:evening", "2:evening", "4:evening"]));
    go(step + 1);
  };

  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
    setCheck(null);
    // A ready goal to accept with one tap (or change): the first idea for this hobby.
    if (n === 1 && !target.trim() && !auto) setTarget(goalIdeas(ownOpen ? own.trim() : hobby, lang)[0] ?? "");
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
      spotlight(`level-${slug(f.level)}`, t(f.level));
      await wait(700);
      setLevel(f.level);
      await wait(450);
      const preset = f.weeks === 4 ? 27 : f.weeks === 8 ? 55 : f.weeks === 12 || f.weeks === 13 ? 89 : 0;
      spotlight(preset ? `deadline-${preset}` : "deadline-date", t("By when: {n} weeks", { n: f.weeks }));
      await wait(700);
      setDeadline(addDays(today, preset || f.weeks * 7 - 1));
      await wait(650);
      if (cancelled) return;
      to(2);
      await wait(550);
      // Keep the free times they already had; otherwise evenings that fit the rhythm (changeable any time).
      setFree((prev) => (prev.size >= f.perWeek ? prev : new Set([0, 2, 4, 1, 3, 5, 6].slice(0, f.perWeek).map((d) => `${d}:evening`))));
      spotlight("free-grid", t("Evenings to start with; you can change them any time"));
      await wait(1100);
      if (cancelled) return;
      to(3);
      await wait(550);
      spotlight(`minutes-${f.minutes}`, t("{n} minutes a session", { n: f.minutes }));
      await wait(650);
      setMinutes(f.minutes);
      spotlight(`per-week-${f.perWeek}`, t("{n} times a week", { n: f.perWeek }));
      await wait(650);
      setPerWeek(f.perWeek);
      await wait(400);
      if (cancelled) return;
      spotlight("build-plan", t("Building your plan"));
      await wait(800);
      spotlight(null);
      setAutoBuilt(true);
      if (f.build) to(PLAN);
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
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || step >= PLAN) return;
    if (!(e.target as HTMLElement).matches("input, textarea")) return;
    e.preventDefault();
    void next();
  };

  const payload = React.useMemo(
    () => ({ hobby: chosenHobby, target: target.trim(), level, deadline, minutes: minutes ?? 25, perWeek: pace, freeSlots: slots, skipped, first: firstTime }),
    // slots is derived from `free`; a new object only when an answer really changes, so the plan is requested once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chosenHobby, target, level, deadline, minutes, pace, free, skipped, firstTime],
  );

  return (
    <div className="mx-auto max-w-3xl" onKeyDown={onEnter}>
      <div className="mb-8">
        <div className="eyebrow mb-2">{firstTime ? `Welcome${firstName ? `, ${firstName}` : ""}` : t("New goal")}</div>
        <h1 className="title">{t(["What do you want to learn?", "What is the goal?", "When are you free?", "How long, how often?", "Your plan"][step]!)}</h1>
        {step < PLAN && <p className="mt-2 text-[14px] text-muted">{t("Step {n} of {total}", { n: step + 1, total: STEPS.length })}</p>}
        <div className="mt-6 flex gap-2">
          {STEPS.map((s, i) => (
            <div key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash">
              <motion.div className="h-full bg-accent" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4, ease }} />
            </div>
          ))}
        </div>
      </div>

      {/* The steps slide in sideways: clip that, or every step change would scroll the page horizontally. */}
      <div className="relative -mx-2 min-h-[420px] overflow-x-clip px-2">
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
              <div className="space-y-7">
                <div>
                  <div className="relative">
                    <Textarea
                      data-guide="goal-target"
                      data-ai-id="goal-target"
                      value={target}
                      aria-invalid={check?.verdict === "invalid" || (touchedTarget && target.trim().length < 3) || undefined}
                      aria-describedby="goal-help"
                      onChange={(e) => {
                        setTarget(e.target.value);
                        setCheck(null);
                      }}
                      onBlur={() => setTouchedTarget(true)}
                      maxLength={200}
                      className="min-h-28 pr-16 text-[18px]"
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
                    <p id="goal-help" className={cn("mt-2 text-[13px]", touchedTarget && target.trim().length > 0 && target.trim().length < 3 ? "text-red" : "text-faint")}>
                      {touchedTarget && target.trim().length > 0 && target.trim().length < 3 ? t("A few words is enough, like the ideas below.") : t("Tap an idea or say it your way. The mic works too.")}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ideas.map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        onClick={() => {
                          setTarget(idea);
                          setCheck(null);
                        }}
                        className={cn(
                          "max-w-full rounded-full border px-3 py-1.5 text-left text-[13px] transition",
                          target.trim() === idea ? "border-ink bg-ink text-on-ink" : "border-line-strong text-body hover:border-ink hover:text-ink",
                        )}
                      >
                        {idea}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-3 text-[15px] font-medium text-ink">{t("Where are you starting?")}</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {LEVELS.map((l, i) => (
                      <motion.button
                        key={l}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        data-guide={`level-${slug(l)}`}
                        aria-pressed={level === l}
                        onClick={() => setLevel(l)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-2xl border p-3 text-left text-[14px] transition-colors",
                          level === l ? "border-ink bg-ink text-on-ink" : "border-line hover:border-line-strong",
                        )}
                      >
                        <span className="flex h-4 items-end gap-0.5" aria-hidden>
                          {[0, 1, 2, 3].map((b) => (
                            <span key={b} className={cn("w-1 rounded-full", b <= i ? (level === l ? "bg-accent" : "bg-ink") : "bg-line-strong")} style={{ height: 6 + b * 3 }} />
                          ))}
                        </span>
                        <span className="font-medium">{t(l)}</span>
                      </motion.button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-3 text-[15px] font-medium text-ink">{t("By when?")}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      ["4 weeks", 27],
                      ["8 weeks", 55],
                      ["3 months", 89],
                    ].map(([label, d]) => {
                      const value = addDays(today, d as number);
                      return (
                        <button
                          key={label}
                          type="button"
                          data-guide={`deadline-${d}`}
                          aria-pressed={deadline === value}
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
                    <Input type="date" data-guide="deadline-date" aria-label={t("Pick a date")} min={addDays(today, 1)} value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-10 w-auto" />
                  </div>
                  {deadline && deadline <= today && <p className="mt-2 text-[13px] text-red">{t("Pick a date after today.")}</p>}
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <p className="mb-3 text-[14px] text-muted">{t("Tap the times that usually work. Sessions only go there, and never on top of each other.")}</p>
                {google ? (
                  <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-green-bg px-3 py-1 text-[12px] font-medium text-green">
                    <Check className="size-3.5" /> {t("Google Calendar is connected: lessons avoid your meetings and classes.")}
                  </p>
                ) : (
                  <p className="mb-3 text-[13px] text-faint">{t("Use Google Calendar? Connect it later in Connections and lessons will avoid your meetings.")}</p>
                )}
                <FreeGrid free={free} setFree={setFree} />
                <p className="mt-3 text-[13px] text-muted" aria-live="polite">
                  {free.size ? t("{n} free blocks a week.", { n: free.size }) : t("Nothing picked yet: evenings are a good start.")}
                </p>
              </div>
            )}

            {step === 3 && (
              <div className="grid gap-8 sm:grid-cols-2">
                <div>
                  <div className="mb-3 text-[15px] font-medium text-ink">{t("Minutes per session")}</div>
                  <div className="flex flex-wrap gap-2">
                    {[15, 20, 25, 30, 45, 60].map((m) => (
                      <button key={m} type="button" data-guide={`minutes-${m}`} aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={cn("h-10 min-w-14 rounded-full border px-3 text-[14px] tabular transition", minutes === m ? "border-ink bg-ink text-on-ink" : "border-line-strong hover:border-ink")}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[13px] text-faint">{t("Short and regular beats long and rare. 25 minutes is a sweet spot.")}</p>
                </div>
                <div>
                  <div className="mb-3 text-[15px] font-medium text-ink">{t("Sessions per week")}</div>
                  <div className="flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <button key={n} type="button" data-guide={`per-week-${n}`} aria-pressed={pace === n} onClick={() => setPerWeek(n)} className={cn("size-10 rounded-full border text-[14px] tabular transition", pace === n ? "border-ink bg-ink text-on-ink" : "border-line-strong hover:border-ink")}>
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[13px] text-faint">
                    {pace > free.size && free.size > 0
                      ? t("More sessions than free blocks: extra ones go to your usual time on other days.")
                      : t("Matches your free blocks. Change it any time.")}
                  </p>
                </div>
              </div>
            )}

            {step === PLAN && (
              <Generate payload={payload} auto={autoBuilt} onDone={(goalId) => router.push(`/goals/${goalId}?new=1`)} onEdit={() => go(1)} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {step < PLAN && (
        // On a phone the row floats just above the tab bar and its coach button, so Continue is always in reach.
        <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-30 mt-8 flex items-center justify-between gap-2 rounded-[22px] border border-line bg-surface/95 p-2 shadow-[var(--shadow-float)] backdrop-blur-xl max-sm:[&_button]:px-3.5 lg:static lg:rounded-none lg:border-x-0 lg:border-b-0 lg:bg-transparent lg:p-0 lg:pt-6 lg:shadow-none lg:backdrop-blur-none">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
            {/* The narrowest phones have no room for three words: there Back is its arrow. */}
            <ArrowLeft /> <span className="max-[359px]:sr-only">{t("Back")}</span></Button>
          <div className="flex items-center gap-1 sm:gap-2">
            {step > 0 && (
              <Button variant="ghost" onClick={skip} disabled={auto || checking} data-ai-id="wizard-skip">
                {t("Skip")}
              </Button>
            )}
          <Button
            variant={step === PLAN - 1 ? "accent" : "primary"}
            size="lg"
            disabled={!canNext || auto}
            loading={checking}
            data-guide={step === PLAN - 1 ? "build-plan" : "wizard-next"}
            data-ai-id={step === PLAN - 1 ? "build-plan" : "wizard-next"}
            onClick={() => void next()}
          >
            {checking ? (
              t("Checking…")
            ) : step === PLAN - 1 ? (
              <>
                <Wand2 /> {t("Build my plan")}</>
            ) : (
              <>
                {t("Continue")}{" "}<ArrowRight />
              </>
            )}
          </Button>
          </div>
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
  payload: { hobby: string; target: string; level: string; deadline: string; minutes: number; perWeek: number; freeSlots: Slot[]; skipped?: number; first?: boolean };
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
      {/* Phones: icon and text on one row, the button full width below. From 640 px: one row. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4 rounded-[24px] border border-line bg-surface p-5 sm:flex sm:flex-nowrap">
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
          <Button variant="accent" data-guide="open-plan" className="col-span-2 w-full sm:w-auto" onClick={() => onDone(saved.goalId)}>
            {t("Open my plan")}{" "}<ArrowRight />
          </Button>
        )}
        {error && !saved && (
          <Button variant="outline" className="col-span-2 w-full sm:w-auto" onClick={onEdit}>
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

/** Tap-to-select free time: three parts of the day across the week. */
function FreeGrid({ free, setFree }: { free: Set<string>; setFree: React.Dispatch<React.SetStateAction<Set<string>>> }) {
  const t = useT();
  return (
    // The whole week fits the narrowest phone: a sideways-scrolling grid hid Friday to Sunday.
    <div data-guide="free-grid" data-ai-id="free-grid">
      <div className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] gap-1 sm:grid-cols-[84px_repeat(7,minmax(0,1fr))] sm:gap-1.5">
        <div />
        {DAY_NAMES.map((d) => (
          <div key={d} className="pb-1 text-center text-[11px] font-medium text-muted sm:text-[12px]">
            {t(d)}
          </div>
        ))}
        {PARTS.map((p) => (
          <React.Fragment key={p.key}>
            <div className="flex items-center gap-1.5 pr-1 text-[12px] text-body sm:text-[13px]">
              <p.icon className="hidden size-4 text-muted sm:block" aria-hidden />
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
                  aria-pressed={on}
                  onClick={() =>
                    setFree((s) => {
                      const n = new Set(s);
                      if (n.has(k)) n.delete(k);
                      else n.add(k);
                      return n;
                    })
                  }
                  className={cn("h-11 rounded-lg border transition-colors sm:rounded-xl", on ? "border-accent bg-accent" : "border-line bg-surface-2 hover:border-line-strong")}
                  aria-label={`${t(DAY_NAMES[d]!)} ${t(p.label)} ${p.start}–${p.end}`}
                >
                  {on && <Check className="mx-auto size-4 text-white" aria-hidden />}
                </motion.button>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

"use client";
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, ArrowLeft, ArrowRight, Lightbulb, Pencil, Wand2 } from "lucide-react";
import { HOBBIES, LEVELS } from "@hobby/config";
import { Dawn, Hot } from "@/components/app/page";
import { spotlight, takeWizardFill, type WizardFill } from "@/components/guide/bus";
import { Button } from "@/components/ui/button";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { Input, Textarea } from "@/components/ui/primitives";
import { VoiceButton } from "@/components/voice/voice-button";
import { quickGoalCheck, reasonText, type GoalCheck } from "@/lib/goal-check";
import { goalIdeas } from "@/lib/goal-ideas";
import { useLang, useT } from "@/lib/i18n-client";
import { ease } from "@/lib/motion";
import type { StartChoices } from "@/lib/start-choices";
import { useToday } from "@/lib/today-client";
import { addDays, cn } from "@/lib/utils";
import { EVENINGS, FreeGrid, gridFrom, slotsFrom, type Slot } from "./free-grid";

export type Answers = { hobby: string; target: string; level: string; deadline: string; minutes: number; perWeek: number; freeSlots: Slot[]; free: string[] };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const MINUTES = [15, 20, 25, 30, 45, 60];
const WEEKS = [
  { label: "4 weeks", days: 27 },
  { label: "8 weeks", days: 55 },
  { label: "3 months", days: 89 },
];
/** What do you want to learn, what is the goal, when are you free. The plan comes after the last one. */
export const PLAN = 3;
const TITLES = [
  ["What do you want to", "learn?"],
  ["What is your", "goal?"],
  ["When are you", "free?"],
] as const;

const chip = (on: boolean) => cn("h-11 rounded-full border px-4 text-[15px] font-medium transition", on ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-surface text-body hover:border-ink hover:text-ink");

/**
 * The three questions behind every plan, one at a time. Everything after the hobby has a good answer already
 * chosen, so the shortest way through is three taps. Visitors (/start) and accounts (/new) use the same ones.
 */
export function Questions({
  hello,
  note,
  defaults,
  kept,
  voice = false,
  check: askCheck,
  children,
}: {
  /** A line above the first question. */
  hello?: string;
  /** A line under the free time (Google Calendar). */
  note?: React.ReactNode;
  defaults?: { minutes: number; freeSlots: Slot[] };
  /** Answers given before the account existed: straight to the plan. */
  kept?: StartChoices | null;
  voice?: boolean;
  check: (hobby: string, target?: string) => Promise<GoalCheck | null>;
  children: (answers: Answers, o: { edit: () => void; auto: boolean }) => React.ReactNode;
}) {
  const t = useT();
  const lang = useLang();
  const today = useToday();
  const reduce = useReducedMotion();
  const known = HOBBIES.some((h) => h.name === kept?.hobby);
  const [step, setStep] = React.useState(kept ? PLAN : 0);
  const [dir, setDir] = React.useState(1);
  const [hobby, setHobby] = React.useState(kept && known ? kept.hobby : "");
  const [ownOpen, setOwnOpen] = React.useState(Boolean(kept && !known));
  const [own, setOwn] = React.useState(kept && !known ? kept.hobby : "");
  const [target, setTarget] = React.useState(kept?.target ?? "");
  const [level, setLevel] = React.useState<string>(kept?.level ?? "Beginner");
  const [deadline, setDeadline] = React.useState(() => (kept && kept.deadline > today ? kept.deadline : addDays(today, 55)));
  const [free, setFree] = React.useState<Set<string>>(() => {
    if (kept) return new Set(kept.free);
    const saved = gridFrom(defaults?.freeSlots ?? []);
    return saved.size ? saved : new Set(EVENINGS);
  });
  const usual = kept?.minutes ?? defaults?.minutes;
  const [minutes, setMinutes] = React.useState(usual && MINUTES.includes(usual) ? usual : 25);
  const [perWeek, setPerWeek] = React.useState<number | null>(kept?.perWeek ?? null);
  const [touched, setTouched] = React.useState(false);

  const chosen = ownOpen ? own.trim() : hobby;
  const pace = perWeek ?? Math.min(7, Math.max(1, free.size || 3));
  const ideas = goalIdeas(chosen, lang);
  const canNext = [chosen.length > 0 && chosen.length <= 32, target.trim().length >= 3 && deadline > today, true, true][step];

  // A question starts at its top, also when the last one was scrolled.
  const top = React.useRef<HTMLHeadingElement>(null);
  const [auto, setAuto] = React.useState(false);
  const go = (n: number, forHobby = chosen) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
    setCheck(null);
    // A ready goal to accept with one tap (or change): the first idea for this hobby.
    if (n === 1 && !auto && (!target.trim() || (!touched && !goalIdeas(forHobby, lang).includes(target)))) setTarget(goalIdeas(forHobby, lang)[0] ?? "");
    window.scrollTo({ top: 0 });
    // Screen readers and the keyboard follow to the new question.
    setTimeout(() => top.current?.focus({ preventScroll: true }), 60);
  };

  // Random letters, "not a hobby" or a goal for another hobby stop here, with a reason and ideas.
  const [checking, setChecking] = React.useState(false);
  const [check, setCheck] = React.useState<GoalCheck | null>(null);
  const passed = React.useRef(new Set<string>());
  const next = async (opts: { anyway?: boolean } = {}) => {
    if (!canNext || checking) return;
    if (!(step === 1 || (step === 0 && ownOpen))) return go(step + 1);
    const about = step === 1 ? target.trim() : undefined;
    const key = `${chosen}\u0000${about ?? ""}`;
    if (opts.anyway || (about && ideas.includes(about))) passed.current.add(key);
    if (passed.current.has(key)) return go(step + 1);
    const quick = quickGoalCheck(chosen, about);
    if (quick.verdict === "invalid") return setCheck(quick);
    setChecking(true);
    const r = await askCheck(chosen, about);
    setChecking(false);
    if (r && r.verdict !== "ok") return setCheck(r);
    passed.current.add(key);
    go(step + 1);
  };

  // The coach's autopilot: fills every step on screen, highlighting each choice, then builds the plan.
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
      const listed = HOBBIES.find((h) => h.name.toLowerCase() === f.hobby.toLowerCase());
      if (listed) {
        spotlight(`hobby-${slug(listed.name)}`, t("Picking {hobby}", { hobby: t(listed.name) }));
        await wait(800);
        setOwnOpen(false);
        setHobby(listed.name);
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
    const look = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const f = takeWizardFill();
        if (f) void run(f);
      }, 0);
    };
    look();
    window.addEventListener("hobby:wizard-fill", look);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      spotlight(null);
      window.removeEventListener("hobby:wizard-fill", look);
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

  const answers = React.useMemo<Answers>(
    () => ({ hobby: chosen, target: target.trim(), level, deadline, minutes, perWeek: pace, freeSlots: slotsFrom(free), free: [...free] }),
    [chosen, target, level, deadline, minutes, pace, free],
  );

  const short = touched && target.trim().length > 0 && target.trim().length < 3;
  return (
    <div className="flex flex-1 flex-col" onKeyDown={onEnter}>
      <Dawn />
      {step >= PLAN ? (
        <Plan render={children} answers={answers} auto={autoBuilt} edit={() => go(1)} />
      ) : (
        <div className="mx-auto flex w-full max-w-[880px] flex-1 flex-col">
          <div className="text-center">
            <div className="mx-auto flex w-40 gap-1.5" role="img" aria-label={t("Step {n} of {total}", { n: step + 1, total: PLAN })}>
              {TITLES.map((_, i) => (
                <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-line-strong/70">
                  <motion.span className="block h-full rounded-full bg-accent" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: reduce ? 0 : 0.4, ease }} />
                </span>
              ))}
            </div>
            {hello && step === 0 && <p className="mt-6 text-[16px] text-muted">{hello}</p>}
          </div>

          {/* The steps slide in sideways: clip that, or every step change would scroll the page horizontally. */}
          <div className="-mx-4 mt-6 overflow-x-clip px-4">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div key={step} custom={dir} initial={{ opacity: 0, x: reduce ? 0 : dir * 32 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduce ? 0 : dir * -32 }} transition={{ duration: 0.24, ease }}>
                <h1 ref={top} tabIndex={-1} className="display text-balance text-center outline-none">
                  {t(TITLES[step]![0])} <Hot>{t(TITLES[step]![1])}</Hot>
                </h1>

                {step === 0 && (
                  <div className="mt-9 sm:mt-12">
                    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3">
                      {HOBBIES.map((h) => {
                        const on = !ownOpen && hobby === h.name;
                        return (
                          <button
                            key={h.name}
                            type="button"
                            aria-pressed={on}
                            data-guide={`hobby-${slug(h.name)}`}
                            disabled={auto}
                            onClick={() => {
                              setOwnOpen(false);
                              setHobby(h.name);
                              // The tap is the answer: show it for a moment, then the next question.
                              setTimeout(() => go(1, h.name), reduce ? 0 : 180);
                            }}
                            className={cn("flex min-w-0 flex-col items-center gap-2.5 rounded-[22px] border px-1.5 py-4 transition-[border-color,background-color,transform] active:scale-[0.97] sm:py-8", on ? "border-ink bg-ink text-on-ink" : "border-line bg-surface text-ink hover:border-ink")}
                          >
                            <HobbyIcon value={h.icon} size="lg" framed={false} className="size-7" />
                            <span className="max-w-full break-words text-[14px] font-medium leading-tight sm:text-[15px]">{t(h.name)}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        aria-pressed={ownOpen}
                        data-guide={ownOpen ? undefined : "own-hobby"}
                        disabled={auto}
                        onClick={() => {
                          setOwnOpen(true);
                          setHobby("");
                        }}
                        className={cn("col-span-2 flex min-w-0 flex-col items-center justify-center gap-2.5 rounded-[22px] border border-dashed px-3 py-4 transition active:scale-[0.97] sm:py-8", ownOpen ? "border-ink bg-ink text-on-ink" : "border-line-strong text-ink hover:border-ink")}
                      >
                        <Pencil className="size-6" strokeWidth={1.75} aria-hidden />
                        <span className="text-[14px] font-medium leading-tight sm:text-[15px]">{t("Something else")}</span>
                      </button>
                    </div>
                    {ownOpen && (
                      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mt-5 max-w-lg">
                        <Input
                          autoFocus
                          data-guide="own-hobby"
                          value={own}
                          maxLength={32}
                          aria-label={t("Name your hobby")}
                          aria-invalid={check?.verdict === "invalid" || undefined}
                          onChange={(e) => {
                            setOwn(e.target.value);
                            setCheck(null);
                          }}
                          placeholder={t("Name it: juggling, sewing, salsa…")}
                          className="h-14 text-center text-[18px]"
                        />
                        {check && <CheckNotice check={check} onAnyway={() => void next({ anyway: true })} />}
                      </motion.div>
                    )}
                  </div>
                )}

                {step === 1 && (
                  <div className="mx-auto mt-9 max-w-2xl sm:mt-12">
                    <div className="relative">
                      <Textarea
                        data-guide="goal-target"
                        data-ai-id="goal-target"
                        aria-label={t("Your goal, in your words")}
                        value={target}
                        aria-invalid={check?.verdict === "invalid" || short || undefined}
                        aria-describedby="goal-help"
                        onChange={(e) => {
                          setTarget(e.target.value);
                          setTouched(true);
                          setCheck(null);
                        }}
                        maxLength={200}
                        rows={2}
                        className={cn("min-h-24 rounded-[24px] px-5 py-4 text-[20px] font-medium leading-snug text-ink sm:text-[22px]", voice && "pr-20")}
                        placeholder={t("Write your own goal")}
                      />
                      {voice && (
                        <div className="absolute bottom-4 right-4">
                          <VoiceButton
                            size="lg"
                            onInterim={(v) => setTarget(v)}
                            onText={(v) => {
                              setTarget(v);
                              setTouched(true);
                              setCheck(null);
                            }}
                          />
                        </div>
                      )}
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
                      <p id="goal-help" className={cn("mt-3 text-[14px]", short ? "text-red" : "text-muted")}>
                        {short ? t("A few words is enough, like the ideas below.") : t("Keep this one, change it, or pick another:")}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {ideas.map((idea) => (
                        <button
                          key={idea}
                          type="button"
                          aria-pressed={target.trim() === idea}
                          onClick={() => {
                            setTarget(idea);
                            setCheck(null);
                          }}
                          className={cn("max-w-full rounded-full border px-4 py-2.5 text-left text-[14px] transition", target.trim() === idea ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-surface text-body hover:border-ink hover:text-ink")}
                        >
                          {idea}
                        </button>
                      ))}
                    </div>
                    <Row label={t("You are starting as")}>
                      {LEVELS.map((l) => (
                        <button key={l} type="button" data-guide={`level-${slug(l)}`} aria-pressed={level === l} onClick={() => setLevel(l)} className={chip(level === l)}>
                          {t(l)}
                        </button>
                      ))}
                    </Row>
                    <Row label={t("Get there in")}>
                      {WEEKS.map((w) => {
                        const value = addDays(today, w.days);
                        return (
                          <button key={w.days} type="button" data-guide={`deadline-${w.days}`} aria-pressed={deadline === value} onClick={() => setDeadline(value)} className={chip(deadline === value)}>
                            {t(w.label)}
                          </button>
                        );
                      })}
                      <Input type="date" data-guide="deadline-date" aria-label={t("Pick a date")} min={addDays(today, 1)} value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-11 w-auto rounded-full" />
                      {deadline <= today && <p className="w-full text-[14px] text-red">{t("Pick a date after today.")}</p>}
                    </Row>
                  </div>
                )}

                {step === 2 && (
                  <div className="mx-auto mt-5 max-w-2xl">
                    <p className="text-center text-[17px] text-muted">{t("Tap the times that usually work. Sessions only go there.")}</p>
                    <div className="mt-8">
                      <FreeGrid free={free} setFree={setFree} />
                    </div>
                    {note && <p className="mt-4 text-[14px] text-muted">{note}</p>}
                    <Row label={t("Minutes per session")}>
                      {MINUTES.map((m) => (
                        <button key={m} type="button" data-guide={`minutes-${m}`} aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={cn(chip(minutes === m), "tabular min-w-12 px-3")}>
                          {m}
                        </button>
                      ))}
                    </Row>
                    <Row label={t("Sessions per week")}>
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <button key={n} type="button" data-guide={`per-week-${n}`} aria-pressed={pace === n} onClick={() => setPerWeek(n)} className={cn(chip(pace === n), "tabular size-10 px-0 sm:size-11")}>
                          {n}
                        </button>
                      ))}
                      {pace > free.size && free.size > 0 && <p className="w-full text-[14px] text-muted">{t("That is more than the times you picked: the extra ones go to your usual time on other days.")}</p>}
                    </Row>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {(step > 0 || ownOpen || hobby) && (
            // Always in reach: at the bottom of the screen on a phone, under the question on a computer.
            <div className="sticky bottom-0 z-20 -mx-4 mt-auto flex items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8 [background:linear-gradient(to_top,var(--bg)_72%,transparent)] sm:static sm:mx-0 sm:mt-12 sm:justify-center sm:[background:none] sm:p-0">
              {step > 0 && (
                <Button type="button" variant="outline" size="xl" className="max-sm:size-14 max-sm:px-0" onClick={() => go(step - 1)} disabled={auto} aria-label={t("Back")}>
                  <ArrowLeft /> <span className="max-sm:hidden">{t("Back")}</span>
                </Button>
              )}
              <Button
                type="button"
                variant="accent"
                size="xl"
                className="flex-1 sm:min-w-56 sm:flex-none"
                disabled={!canNext || auto}
                loading={checking}
                data-guide={step === PLAN - 1 ? "build-plan" : "wizard-next"}
                data-ai-id={step === PLAN - 1 ? "build-plan" : "wizard-next"}
                onClick={() => void next()}
              >
                {step === PLAN - 1 ? (
                  <>
                    <Wand2 /> {t("Build my plan")}
                  </>
                ) : (
                  <>
                    {t("Continue")} <ArrowRight />
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Plan({ render, answers, ...o }: { render: (answers: Answers, o: { edit: () => void; auto: boolean }) => React.ReactNode; answers: Answers; edit: () => void; auto: boolean }) {
  return render(answers, o);
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const id = React.useId();
  return (
    <div className="mt-8" role="group" aria-labelledby={id}>
      <div id={id} className="mb-3 text-[16px] font-medium text-ink">
        {label}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Why the goal cannot be planned yet (or could be clearer), with goals to pick instead. */
function CheckNotice({ check, onPick, onAnyway }: { check: GoalCheck; onPick?: (s: string) => void; onAnyway: () => void }) {
  const t = useT();
  const vague = check.verdict === "vague";
  return (
    <motion.div role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease }} className={cn("mt-3 rounded-[20px] p-4 text-left", vague ? "bg-amber-bg" : "bg-red-bg")}>
      <div className={cn("flex items-start gap-2.5 text-[15px] font-medium", vague ? "text-amber" : "text-red")}>
        {vague ? <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
        <span className="min-w-0 break-words">{check.message || t(reasonText(check.reason))}</span>
      </div>
      {onPick && check.suggestions.length > 0 && (
        <div className="mt-3">
          <div className="mb-2 text-[13px] font-medium text-body">{t("Try one of these:")}</div>
          <div className="flex flex-wrap gap-2">
            {check.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => onPick(s)} className="max-w-full rounded-full border border-line-strong bg-surface px-4 py-2 text-left text-[14px] text-ink transition hover:border-ink">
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

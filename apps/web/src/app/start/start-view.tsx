"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Play, RotateCcw } from "lucide-react";
import { BRAND } from "@hobby/config";
import { Hot } from "@/components/app/page";
import { formatDay } from "@/components/app/session-sheet";
import { timeRange, useHobbyWord } from "@/components/app/when";
import { LangSwitch } from "@/components/shell/lang-switch";
import { Logo } from "@/components/shell/logo";
import { Questions, type Answers } from "@/components/start/questions";
import { Button } from "@/components/ui/button";
import { plural, type Lang } from "@/lib/i18n";
import { LangProvider, useLang, useLocale, useT } from "@/lib/i18n-client";
import { PublicLangProvider, usePublicLang } from "@/lib/public-lang";
import { keepChoices } from "@/lib/start-choices";
import { cn, isoDate } from "@/lib/utils";

type Week = {
  weeks: number;
  total: number;
  sessions: { date: string; start: string; minutes: number; title: string; detail: string; steps: { title: string; minutes: number }[] }[];
  path: { from: number; to: number; title: string }[];
};

export function StartView({ lang }: { lang: Lang }) {
  return (
    <PublicLangProvider lang={lang}>
      <Start />
    </PublicLangProvider>
  );
}

function Start() {
  const { lang } = usePublicLang();
  return (
    <LangProvider lang={lang}>
      {/* Light like the home page they came from, whatever the device's theme. */}
      <div lang={lang} className="light landing-light relative isolate flex min-h-dvh flex-col bg-bg text-body">
        <Bar />
        <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-4 pt-5 sm:px-6 sm:pb-16 sm:pt-10">
          {/* Visitors get the quick rules only; the coach checks the goal again once there is an account. */}
          <Questions check={async () => null}>{(answers, o) => <FirstWeek answers={answers} onEdit={o.edit} />}</Questions>
        </main>
      </div>
    </LangProvider>
  );
}

function Bar() {
  const t = useT();
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between px-4 sm:px-6">
      <Link href="/" className="flex items-center gap-2.5">
        <Logo size={28} />
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">{BRAND.name}</span>
      </Link>
      <div className="flex items-center gap-1">
        <LangSwitch short />
        <Button asChild variant="ghost">
          <Link href="/login">{t("Sign in")}</Link>
        </Button>
      </div>
    </header>
  );
}

/** Their real first week, before anything is asked of them. */
function FirstWeek({ answers, onEdit }: { answers: Answers; onEdit: () => void }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const router = useRouter();
  const word = useHobbyWord();
  const [week, setWeek] = React.useState<Week | null>(null);
  const [error, setError] = React.useState("");
  const [open, setOpen] = React.useState(0);
  const [again, tryAgain] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const ctrl = new AbortController();
    const now = new Date();
    fetch("/api/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...answers, free: undefined, lang, today: isoDate(), now: now.getHours() * 60 + now.getMinutes() }),
      signal: ctrl.signal,
    })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as Week & { error?: string };
        if (!r.ok) return setError(j.error ?? "Could not build the plan.");
        setError("");
        setWeek(j);
      })
      .catch((e: Error) => e.name !== "AbortError" && setError("The connection dropped. Try again."));
    return () => ctrl.abort();
  }, [answers, lang, again]);

  const keep = () => {
    keepChoices({ hobby: answers.hobby, target: answers.target, level: answers.level, deadline: answers.deadline, minutes: answers.minutes, perWeek: answers.perWeek, free: answers.free });
    router.push("/login?mode=signup");
  };

  if (error && !week)
    return (
      <div className="mx-auto max-w-xl py-10 text-center" role="alert">
        <h1 className="display text-balance">{t("That did not work.")}</h1>
        <p className="mt-5 text-[17px] text-muted">{t(error)}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="accent" size="xl" onClick={onEdit}>
            {t("Change my answers")}
          </Button>
          <Button
            variant="outline"
            size="xl"
            onClick={() => {
              setError("");
              tryAgain();
            }}
          >
            <RotateCcw /> {t("Try again")}
          </Button>
        </div>
      </div>
    );

  const n = answers.perWeek;
  return (
    <div className="mx-auto w-full max-w-[920px] pb-32 sm:pb-6">
      <div className="text-center">
        <h1 className="display text-balance">
          {t("Your first week of")} <Hot>{word(answers.hobby)}.</Hot>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-muted [overflow-wrap:anywhere]">
          {week
            ? t("The start of {weeks} to “{goal}”: {times}, {min} minutes each, in the time you said is free.", {
                weeks: `${week.weeks} ${plural(week.weeks, lang, ["week", "weeks"], ["недели", "недель", "недель"])}`,
                goal: answers.target,
                times: `${n} ${plural(n, lang, ["session a week", "sessions a week"], ["занятие в неделю", "занятия в неделю", "занятий в неделю"])}`,
                min: answers.minutes,
              })
            : t("Fitting your sessions into your free time…")}
        </p>
      </div>

      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-4 sm:mt-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ol className="stage relative isolate overflow-hidden rounded-[28px] p-2 text-white sm:p-3">
          {!week
            ? Array.from({ length: Math.min(3, n) }).map((_, i) => <li key={i} aria-hidden className="m-1 h-[76px] animate-pulse rounded-[20px] bg-white/8" />)
            : week.sessions.map((s, i) => {
                const on = open === i;
                return (
                  <li key={`${s.date}${s.start}`} className={cn("rounded-[20px] transition-colors", on && "bg-white/8")}>
                    <button type="button" aria-expanded={on} onClick={() => setOpen(on ? -1 : i)} className="flex w-full items-start gap-4 p-4 text-left sm:gap-5 sm:p-5">
                      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-full", i === 0 ? "bg-accent text-on-accent" : "bg-white/12 text-white/85")}>
                        {i === 0 ? <Play className="ml-0.5 size-4 fill-current" aria-hidden /> : <span className="tabular text-[14px] font-medium">{i + 1}</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] text-white/70 first-letter:uppercase">
                          {formatDay(s.date, locale)}, {timeRange(s)}
                        </span>
                        <span className="mt-0.5 block break-words text-[19px] font-semibold tracking-[-0.02em]">{s.title}</span>
                        {s.detail && <span className="mt-1 block text-[15px] leading-relaxed text-white/75">{s.detail}</span>}
                      </span>
                    </button>
                    {on && (
                      <ul className="space-y-2.5 pb-5 pl-[68px] pr-5 sm:pl-[76px]">
                        {s.steps.map((x, k) => (
                          <li key={k} className="flex items-baseline justify-between gap-4 text-[15px] text-white/85">
                            <span className="min-w-0 break-words">{x.title}</span>
                            <span className="tabular shrink-0 text-[14px] text-white/65">{t("{n} min", { n: x.minutes })}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
        </ol>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-[20px] font-semibold tracking-[-0.03em]">{t("And after that")}</h2>
          <ol className="mt-4 space-y-4">
            {(week?.path ?? []).filter((p) => p.to > 1).map((p) => ({ ...p, from: Math.max(2, p.from) })).map((p) => (
              <li key={p.from}>
                <span className="block text-[13px] text-muted">{p.from === p.to ? t("Week {n}", { n: p.from }) : t("Weeks {a} to {b}", { a: p.from, b: p.to })}</span>
                <span className="block break-words text-[15px] font-medium leading-snug text-ink">{p.title}</span>
              </li>
            ))}
            {!week && [0, 1, 2, 3].map((i) => <li key={i} aria-hidden className="skeleton h-9 rounded-xl" />)}
          </ol>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-center backdrop-blur-xl sm:static sm:mt-10 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          <Button variant="outline" size="xl" onClick={onEdit} className="max-sm:px-5">
            {t("Change")}
          </Button>
          <Button variant="accent" size="xl" disabled={!week} onClick={keep} data-ai-id="keep-plan" className="max-sm:flex-1">
            {t("Keep this plan")} <ArrowRight />
          </Button>
        </div>
        <p className="mt-2 text-[13px] text-muted sm:mt-3 sm:text-[14px]">{t("Free, no card. Next, an account to save it.")}</p>
      </div>
    </div>
  );
}

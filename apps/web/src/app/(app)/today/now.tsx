"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import type { SessionWithGoal } from "@/server/data";
import { Hot } from "@/components/app/page";
import { formatDay } from "@/components/app/session-sheet";
import { TenMinutes } from "@/components/app/ten-minutes";
import { timeRange, useDayName, useHobbyWord } from "@/components/app/when";
import { Button } from "@/components/ui/button";
import { useClientValue } from "@/lib/hooks";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import { useToday } from "@/lib/today-client";
import { greeting, timeToMinutes } from "@/lib/utils";

/** The answer to "what do I do now?": one sentence, one main button, and ten minutes right beside it. */
export function Now({ session, next, doneToday, hasHobby, away, firstName, onOpen }: { session: SessionWithGoal | null; next: SessionWithGoal | null; doneToday: boolean; hasHobby: boolean; away: boolean; firstName: string; onOpen: (r: SessionWithGoal) => void }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const today = useToday();
  const word = useHobbyWord();
  const day = useDayName();
  const hello = useClientValue(greeting, "Hello");
  const colon = lang === "ru" ? " — " : ": ";

  const hour = session ? timeToMinutes(session.s.start) / 60 : 0;
  const part = hour < 12 ? t("This morning") : hour < 17 ? t("This afternoon") : t("Tonight");

  return (
    <section data-tour="next-up" className="mx-auto max-w-3xl pb-10 pt-4 text-center sm:pb-14 sm:pt-10">
      <p className="text-[15px] text-muted">
        {away ? t("Good to have you back, {name}.", { name: firstName }) : `${t(hello)}, ${firstName}.`} <span className="inline-block whitespace-nowrap first-letter:uppercase">{formatDay(today, locale)}</span>
      </p>

      {session ? (
        <>
          <h1 className="display mt-3 text-balance break-words">
            {part}
            {colon}
            <Hot>{word(session.g.hobby)}.</Hot>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[18px] leading-relaxed text-muted">
            <span className="font-medium text-ink">{session.s.title}</span>, {timeRange(session.s)}. {session.s.detail}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="xl" variant="accent" data-tour="start-lesson" className="max-sm:w-full">
              <Link href={`/lesson/${session.s.id}`} data-ai-id="start-session">
                <Play className="fill-current" /> {t("Start session")}
              </Link>
            </Button>
            {session.s.minutes > 10 && <TenMinutes sessionId={session.s.id} size="xl" variant="outline" className="max-sm:w-full" />}
          </div>
          <button onClick={() => onOpen(session)} data-ai-id="session-details" className="mt-4 rounded-full px-3 py-2 text-[14px] text-muted underline-offset-4 transition hover:text-ink hover:underline">
            {t("See the steps, move or skip it")}
          </button>
        </>
      ) : hasHobby ? (
        <>
          <h1 className="display mt-3 text-balance">
            {doneToday ? (
              <>
                {t("Done for today.")} <Hot>{t("Nice work.")}</Hot>
              </>
            ) : (
              <>
                {t("Today is")} <Hot>{t("a free day.")}</Hot>
              </>
            )}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[18px] leading-relaxed text-muted">
            {next ? (
              <>
                {t("Next")}: <span className="font-medium text-ink">{next.s.title}</span>, {day(next.s.date)}, {next.s.start}.
              </>
            ) : (
              t("Your plan is finished. Set a new goal, or practise freely.")
            )}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <TenMinutes goalId={next?.s.goalId} label={doneToday ? t("10 more minutes") : t("Practise 10 minutes anyway")} variant={doneToday ? "outline" : "accent"} size="xl" className="max-sm:w-full" />
            {!next && (
              <Button asChild size="xl" variant="outline" className="max-sm:w-full">
                <Link href="/new">{t("New goal")}</Link>
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <h1 className="display mt-3 text-balance">
            {t("What do you want to")} <Hot>{t("learn?")}</Hot>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[18px] leading-relaxed text-muted">{t("Three short questions, and your first week is planned.")}</p>
          <Button asChild className="mt-8" variant="accent" size="xl">
            <Link href="/new" data-ai-id="start-onboarding">
              {t("Build my plan")} <ArrowRight />
            </Link>
          </Button>
        </>
      )}
    </section>
  );
}

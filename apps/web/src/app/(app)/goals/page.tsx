import Link from "next/link";
import { Plus } from "lucide-react";
import { currentProfile, requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { plural, translate } from "@/lib/i18n";
import { goalCounts, goalsOf, sessionsBetween } from "@/server/data";
import { NoHobby } from "@/components/app/no-hobby";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { addDays, daysBetween, parseIso } from "@/lib/utils";
import { userClock } from "@/server/clock";

export const generateMetadata = pageTitle("Hobbies");

/** "Where am I going?": every hobby with its goal, how far it is, and what comes next. */
export default async function HobbiesPage() {
  const user = await requireUser();
  const [goals, profile, counts, clock] = await Promise.all([goalsOf(user.id, "all"), currentProfile(user.id), goalCounts(user.id), userClock(user.id)]);
  const today = clock.date;
  const upcoming = await sessionsBetween(user.id, today, addDays(today, 60));
  const lang = profile.lang;
  const tr = (s: string, v?: Record<string, string | number>) => translate(s, lang, v);
  const active = goals.filter((g) => g.status === "active");
  const rest = goals.filter((g) => g.status !== "active");
  const dayWord = (d: string) => (d === today ? tr("today") : d === addDays(today, 1) ? tr("tomorrow") : parseIso(d).toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB", { weekday: "long", day: "numeric", month: "long" }));

  if (!goals.length) return <NoHobby lang={lang} />;

  return (
    <div>
      <PageHeader
        title={tr("Your hobbies")}
        actions={
          <Button asChild variant="accent">
            <Link href="/new" data-guide="new-goal">
              <Plus /> {tr("New hobby")}
            </Link>
          </Button>
        }
      />
      <ul className="grid gap-4">
        {active.map((g) => {
          const c = counts.get(g.id) ?? { total: 0, done: 0 };
          const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
          const left = daysBetween(today, g.deadline);
          const next = upcoming.find((r) => r.s.goalId === g.id && r.s.status === "planned");
          return (
            <li key={g.id}>
              <Link href={`/goals/${g.id}`} data-guide="goal-card" className="panel group grid gap-x-10 gap-y-5 p-5 transition hover:border-line-strong sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)] md:items-center">
                <div className="flex min-w-0 items-start gap-4">
                  <HobbyIcon name={g.hobby} value={g.emoji} size="lg" />
                  <div className="min-w-0">
                    <h2 className="break-words text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink">{tr(g.hobby)}</h2>
                    <p className="mt-1 break-words text-[16px] leading-snug text-body">{g.target}</p>
                    <p className="mt-2.5 text-[14px] text-muted">
                      {next ? (
                        <>
                          {tr("Next")}: <span className="text-ink">{next.s.title}</span>, {dayWord(next.s.date)}, {next.s.start}
                        </>
                      ) : (
                        tr("No sessions ahead. Open it to plan what comes next.")
                      )}
                    </p>
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="text-muted">{tr("{done} of {total} sessions", { done: c.done, total: c.total })}</span>
                    <span className="text-muted">{left >= 0 ? `${left} ${plural(left, lang, ["day left", "days left"], ["день остался", "дня осталось", "дней осталось"])}` : tr("Past the date")}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-wash" role="img" aria-label={`${pct}%`}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: g.color }} />
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <details className="group mt-8" open={!active.length}>
          <summary className="tap cursor-pointer text-[15px] font-medium text-muted transition hover:text-ink">
            {tr("Archived")} ({rest.length})
          </summary>
          <ul className="card mt-3 divide-y divide-line px-2">
            {rest.map((g) => (
              <li key={g.id}>
                <Link href={`/goals/${g.id}`} className="flex min-h-16 items-center gap-4 rounded-2xl px-3 py-3 transition hover:bg-wash/60">
                  <HobbyIcon name={g.hobby} value={g.emoji} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink">{tr(g.hobby)}</span>
                    <span className="block truncate text-[13px] text-muted">{g.target}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

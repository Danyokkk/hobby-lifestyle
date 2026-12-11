import Link from "next/link";
import { Plus, Target } from "lucide-react";
import { currentProfile, requireUser } from "@/lib/session";
import { plural, translate } from "@/lib/i18n";
import { goalsOf } from "@/server/data";
import { db, practice } from "@hobby/db";
import { eq, sql } from "drizzle-orm";
import { PageHeader } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Badge, Empty } from "@/components/ui/primitives";
import { daysBetween } from "@/lib/utils";
import { userClock } from "@/server/clock";
import { HobbyIcon } from "@/components/ui/hobby-icon";

export const metadata = { title: "Goals" };

export default async function GoalsPage() {
  const user = await requireUser();
  const [goals, profile] = await Promise.all([goalsOf(user.id, "all"), currentProfile(user.id)]);
  const lang = profile.lang;
  const tr = (s: string, v?: Record<string, string | number>) => translate(s, lang, v);
  const counts = await Promise.all(
    goals.map(async (g) => {
      const [c] = await db()
        .select({ total: sql<number>`count(*)::int`, done: sql<number>`count(*) filter (where ${practice.status}='done')::int` })
        .from(practice)
        .where(eq(practice.goalId, g.id));
      return c ?? { total: 0, done: 0 };
    }),
  );
  const today = (await userClock(user.id)).date;
  return (
    <div>
      <PageHeader
        eyebrow={tr("Goals")}
        title={tr("What you are learning")}
        subtitle={tr("Every goal has weekly milestones, a skill board and a lesson for every session.")}
        actions={
          <Button asChild>
            <Link href="/new">
              <Plus /> {tr("New goal")}
            </Link>
          </Button>
        }
      />
      {goals.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g, i) => {
            const c = counts[i]!;
            const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
            const left = daysBetween(today, g.deadline);
            return (
              <Link key={g.id} href={`/goals/${g.id}`} data-guide="goal-card" className="card group relative overflow-hidden p-6 transition hover:-translate-y-0.5 hover:border-line-strong">
                <div className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full opacity-15 blur-2xl transition group-hover:opacity-30" style={{ background: g.color }} />
                <div className="flex items-start justify-between">
                  <HobbyIcon name={g.hobby} value={g.emoji} size="lg" />
                  {g.status === "active" ? <Badge tone={left < 7 ? "amber" : "neutral"}>{left >= 0 ? `${left} ${plural(left, lang, ["day left", "days left"], ["день остался", "дня осталось", "дней осталось"])}` : tr("Past deadline")}</Badge> : <Badge>{tr(g.status)}</Badge>}
                </div>
                <div className="mt-5 text-[13px] text-muted">
                  {tr(g.hobby)} · {tr(g.level)}
                </div>
                <div className="mt-1 text-[19px] font-semibold leading-snug tracking-[-0.02em] text-ink">{g.target}</div>
                <div className="mt-5 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-wash">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: g.color }} />
                  </div>
                  <span className="tabular text-[13px] font-medium">{pct}%</span>
                </div>
                <div className="mt-2 text-[13px] text-faint">
                  {tr("{done} of {total} sessions · {weeks} weeks", { done: c.done, total: c.total, weeks: g.weeks })}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty icon={<Target />} title={tr("No goals yet. Tell your coach what you want to learn.")} action={<Button asChild><Link href="/new">{tr("New goal")}</Link></Button>} />
      )}
    </div>
  );
}

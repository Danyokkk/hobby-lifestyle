import Link from "next/link";
import { Plus, Target } from "lucide-react";
import { requireUser } from "@/lib/session";
import { goalsOf } from "@/server/data";
import { db, practice } from "@hobby/db";
import { eq, sql } from "drizzle-orm";
import { PageHeader } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Badge, Empty } from "@/components/ui/primitives";
import { daysBetween, isoDate } from "@/lib/utils";

export const metadata = { title: "Goals" };

export default async function GoalsPage() {
  const user = await requireUser();
  const goals = await goalsOf(user.id, "all");
  const counts = await Promise.all(
    goals.map(async (g) => {
      const [c] = await db()
        .select({ total: sql<number>`count(*)::int`, done: sql<number>`count(*) filter (where ${practice.status}='done')::int` })
        .from(practice)
        .where(eq(practice.goalId, g.id));
      return c ?? { total: 0, done: 0 };
    }),
  );
  const today = isoDate();
  return (
    <div>
      <PageHeader
        eyebrow="Goals"
        title="What you are learning"
        subtitle="Every goal has weekly milestones, a skill board and a lesson for every session."
        actions={
          <Button asChild>
            <Link href="/new">
              <Plus /> New goal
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
              <Link key={g.id} href={`/goals/${g.id}`} className="card group relative overflow-hidden p-6 transition hover:-translate-y-0.5 hover:border-line-strong">
                <div className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full opacity-15 blur-2xl transition group-hover:opacity-30" style={{ background: g.color }} />
                <div className="flex items-start justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl bg-wash text-[24px]">{g.emoji}</span>
                  {g.status === "active" ? <Badge tone={left < 7 ? "amber" : "neutral"}>{left >= 0 ? `${left} days left` : "Past deadline"}</Badge> : <Badge>{g.status}</Badge>}
                </div>
                <div className="mt-5 text-[13px] text-muted">
                  {g.hobby} · {g.level}
                </div>
                <div className="mt-1 text-[19px] font-semibold leading-snug tracking-[-0.02em] text-ink">{g.target}</div>
                <div className="mt-5 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-wash">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: g.color }} />
                  </div>
                  <span className="tabular text-[13px] font-medium">{pct}%</span>
                </div>
                <div className="mt-2 text-[13px] text-faint">
                  {c.done} of {c.total} sessions · {g.weeks} weeks
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty icon={<Target />} title="No goals yet. Tell your coach what you want to learn." action={<Button asChild><Link href="/new">New goal</Link></Button>} />
      )}
    </div>
  );
}

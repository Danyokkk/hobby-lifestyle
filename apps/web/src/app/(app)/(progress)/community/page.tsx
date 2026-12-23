import Link from "next/link";
import { levelFor } from "@hobby/config";
import { currentProfile, requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { translate } from "@/lib/i18n";
import { leaderboard } from "@/server/data";
import { PageHeader } from "@/components/app/page";
import { Avatar } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export const generateMetadata = pageTitle("Leaderboard");

export default async function LeaderboardPage() {
  const user = await requireUser();
  const [rows, profile] = await Promise.all([leaderboard(30, user.id), currentProfile(user.id)]);
  const tr = (s: string, v?: Record<string, string | number>) => translate(s, profile.lang, v);
  return (
    <div>
      <PageHeader
        title={tr("Leaderboard")}
        subtitle={
          <>
            {tr("Everyone here is learning something. Others see your first name and XP, nothing else.")}{" "}
            <Link href="/settings#privacy" className="font-medium text-ink underline underline-offset-4">
              {tr("Change")}
            </Link>
          </>
        }
      />
      {rows.length ? (
        <ol className="panel divide-y divide-line px-3 sm:px-5">
          {rows.map((r, i) => {
            const me = r.id === user.id;
            return (
              <li key={r.id} className={cn("flex items-center gap-4 px-2 py-3.5", me && "-mx-1 rounded-2xl bg-accent-wash px-3")}>
                <span className={cn("w-7 shrink-0 text-center text-[17px] font-semibold tabular", i < 3 ? "text-accent-deep" : "text-muted")}>{i + 1}</span>
                <Avatar name={r.name} image={r.image} color={r.color} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-medium text-ink">
                    {r.name} {me && <span className="font-normal text-muted">{tr("(you)")}</span>}
                  </p>
                  <p className="text-[13px] text-muted">{tr("Level {n}", { n: levelFor(r.xp).level })}</p>
                </div>
                <span className="tabular text-[16px] font-semibold text-ink">{r.xp} XP</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="panel px-6 py-14 text-center text-[17px] text-muted">{tr("Nobody is here yet. Finish a session to be the first.")}</p>
      )}
    </div>
  );
}

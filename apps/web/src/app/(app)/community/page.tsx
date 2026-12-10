import { levelFor } from "@hobby/config";
import { requireUser } from "@/lib/session";
import { leaderboard } from "@/server/data";
import { PageHeader } from "@/components/shell/shell";
import { Avatar } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export const metadata = { title: "Community" };

export default async function CommunityPage() {
  const user = await requireUser();
  const rows = await leaderboard(30);
  return (
    <div>
      <PageHeader eyebrow="Community" title="Leaderboard" subtitle="Everyone learning something. Turn yourself off the board in Settings." />
      <div className="mx-auto max-w-3xl space-y-2">
        {rows.map((r, i) => {
          const lvl = levelFor(r.xp);
          return (
            <div key={r.id} className={cn("card flex items-center gap-4 p-4", r.id === user.id && "border-accent-line bg-accent-wash/40")}>
              <span className={cn("w-8 text-center text-[18px] font-bold tabular", i < 3 ? "text-ink" : "text-faint")}>{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
              <Avatar name={r.name} image={r.image} color={r.color} size={40} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-ink">
                  {r.name} {r.id === user.id && <span className="text-[12px] text-accent-deep">(you)</span>}
                </div>
                <div className="text-[13px] text-muted">Level {lvl.level}</div>
              </div>
              <span className="tabular text-[15px] font-semibold text-ink">{r.xp} XP</span>
            </div>
          );
        })}
        {!rows.length && <p className="text-muted">The board is empty. Finish a session to be the first.</p>}
      </div>
    </div>
  );
}

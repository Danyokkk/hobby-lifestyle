import { requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { goalsOf, stats } from "@/server/data";
import { StatsView } from "./stats-view";

export const generateMetadata = pageTitle("Progress");

export default async function ProgressPage() {
  const user = await requireUser();
  const [s, goals] = await Promise.all([stats(user.id), goalsOf(user.id)]);
  return <StatsView s={s} hasHobby={goals.length > 0} />;
}

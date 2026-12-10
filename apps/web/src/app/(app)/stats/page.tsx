import { requireUser } from "@/lib/session";
import { stats } from "@/server/data";
import { StatsView } from "./stats-view";

export const metadata = { title: "Stats" };

export default async function StatsPage() {
  const user = await requireUser();
  return <StatsView s={await stats(user.id)} />;
}

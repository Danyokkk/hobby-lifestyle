import { requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { goalsOf, habitsWithLogs } from "@/server/data";
import { userClock } from "@/server/clock";
import { HabitsView } from "./habits-view";

export const generateMetadata = pageTitle("Small habits");

export default async function HabitsPage() {
  const user = await requireUser();
  const clock = await userClock(user.id);
  const [habits, goals] = await Promise.all([habitsWithLogs(user.id, 140, clock.date), goalsOf(user.id)]);
  return <HabitsView habits={habits} hobbies={goals.map((g) => g.hobby)} />;
}

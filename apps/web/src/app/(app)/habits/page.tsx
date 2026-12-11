import { requireUser } from "@/lib/session";
import { habitsWithLogs } from "@/server/data";
import { userClock } from "@/server/clock";
import { HabitsView } from "./habits-view";

export const metadata = { title: "Habits" };

export default async function HabitsPage() {
  const user = await requireUser();
  const clock = await userClock(user.id);
  return <HabitsView habits={await habitsWithLogs(user.id, 140, clock.date)} />;
}

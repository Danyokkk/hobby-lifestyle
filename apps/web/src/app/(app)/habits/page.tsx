import { requireUser } from "@/lib/session";
import { habitsWithLogs } from "@/server/data";
import { HabitsView } from "./habits-view";

export const metadata = { title: "Habits" };

export default async function HabitsPage() {
  const user = await requireUser();
  return <HabitsView habits={await habitsWithLogs(user.id, 140)} />;
}

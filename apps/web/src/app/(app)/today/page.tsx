import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { dashboard } from "@/server/data";
import { TodayView } from "./today-view";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  const user = await requireUser();
  const data = await dashboard(user.id);
  if (!data.goals.length && !data.profile.onboarded) redirect("/new");
  return <TodayView data={data} firstName={user.name.split(" ")[0] ?? user.name} />;
}

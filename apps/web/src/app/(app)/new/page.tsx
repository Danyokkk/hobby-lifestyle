import { requireUser, currentProfile } from "@/lib/session";
import { NewGoalWizard } from "./wizard";

export const metadata = { title: "New goal" };

export default async function NewGoalPage() {
  const user = await requireUser();
  const profile = await currentProfile(user.id);
  return <NewGoalWizard firstName={user.name.split(" ")[0] ?? ""} firstTime={!profile.onboarded} />;
}

import { requireUser, currentProfile } from "@/lib/session";
import { hasCalendarAccess } from "@/server/google/sync";
import { NewGoalWizard } from "./wizard";

export const metadata = { title: "New goal" };

export default async function NewGoalPage() {
  const user = await requireUser();
  const [profile, google] = await Promise.all([currentProfile(user.id), hasCalendarAccess(user.id).catch(() => false)]);
  return (
    <NewGoalWizard
      firstName={user.name.split(" ")[0] ?? ""}
      firstTime={!profile.onboarded}
      google={google}
      defaults={{ minutes: profile.sessionMinutes, freeSlots: profile.freeSlots }}
    />
  );
}

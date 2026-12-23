import { requireUser, currentProfile } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { hasCalendarAccess } from "@/server/google/sync";
import { NewHobby } from "./wizard";

export const generateMetadata = pageTitle("New hobby");

export default async function NewHobbyPage() {
  const user = await requireUser();
  const [profile, google] = await Promise.all([currentProfile(user.id), hasCalendarAccess(user.id).catch(() => false)]);
  return (
    <NewHobby
      firstName={user.name.split(" ")[0] ?? ""}
      firstTime={!profile.onboarded}
      google={google}
      defaults={{ minutes: profile.sessionMinutes, freeSlots: profile.freeSlots }}
    />
  );
}

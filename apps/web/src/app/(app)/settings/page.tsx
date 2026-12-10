import { requireUser, currentProfile } from "@/lib/session";
import { SettingsView } from "./settings-view";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const profile = await currentProfile(user.id);
  return (
    <SettingsView
      user={{ name: user.name, email: user.email, isDemo: user.isDemo }}
      profile={{
        freeSlots: profile.freeSlots,
        sessionMinutes: profile.sessionMinutes,
        assistantLearning: profile.assistantLearning,
        showOnLeaderboard: profile.showOnLeaderboard,
        lang: profile.lang,
        timezone: profile.timezone,
      }}
    />
  );
}

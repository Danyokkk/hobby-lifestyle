import { requireUser, currentProfile } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { SettingsView } from "./settings-view";
import { signInWays } from "@/server/account";
import { recentSignIns } from "@/server/activity";

export const generateMetadata = pageTitle("Settings");

export default async function SettingsPage() {
  const user = await requireUser();
  const [profile, signIns, ways] = await Promise.all([currentProfile(user.id), recentSignIns(user.id), signInWays(user.id)]);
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
        notifyPrefs: profile.notifyPrefs,
      }}
      signIns={signIns}
      ways={ways}
    />
  );
}

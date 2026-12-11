import { levelFor } from "@hobby/config";
import { requireUser, currentProfile } from "@/lib/session";
import { activeDays, streakFrom } from "@/server/data";
import { isAdmin } from "@/server/admin";
import { Shell } from "@/components/shell/shell";
import { Assistant } from "@/components/assistant/assistant";
import { TourHost } from "@/components/tour/tour";
import { TimezoneSync } from "@/components/shell/timezone";
import { LangProvider } from "@/lib/i18n-client";

export const dynamic = "force-dynamic";
import { GuideLayer } from "@/components/guide/guide-layer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [profile, days, admin] = await Promise.all([currentProfile(user.id), activeDays(user.id, 60), isAdmin(user)]);
  const lvl = levelFor(profile.xp);
  const streak = streakFrom(days);
  return (
    <LangProvider lang={profile.lang}>
    <Shell
      user={{
        name: user.name,
        email: user.email,
        image: user.image,
        isDemo: user.isDemo,
        isAdmin: admin,
        color: profile.avatarColor,
        level: lvl.level,
        progress: lvl.progress,
        streak: streak.current,
        streakToday: streak.today,
      }}
    >
      {children}
      <Assistant
        firstName={user.name.split(" ")[0] ?? user.name}
        learning={profile.assistantLearning}
        noticeSeen={profile.learningNoticeSeen}
      />
      <TourHost seen={profile.toursSeen} />
      <GuideLayer />
      <TimezoneSync current={profile.timezone} />
    </Shell>
    </LangProvider>
  );
}

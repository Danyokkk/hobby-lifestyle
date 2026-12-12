import { ProposalBar } from "@/components/assistant/proposal-bar";
import { AiCursor, CoachTimer } from "@/components/assistant/coach-hands";
import { levelFor } from "@hobby/config";
import { requireUser, currentProfile } from "@/lib/session";
import { activeDays, streakFrom } from "@/server/data";
import { isAdmin } from "@/server/admin";
import { Shell } from "@/components/shell/shell";
import { Assistant } from "@/components/assistant/assistant";
import { TourHost } from "@/components/tour/tour";
import { TimezoneSync } from "@/components/shell/timezone";
import { LangProvider } from "@/lib/i18n-client";
import { TodayProvider } from "@/lib/today-client";
import { userClock } from "@/server/clock";
import { PendingSync } from "@/components/app/pending-sync";
import { ActivityTracker } from "@/components/shell/activity-tracker";

export const dynamic = "force-dynamic";
import { GuideLayer } from "@/components/guide/guide-layer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const clock = await userClock(user.id);
  const [profile, days, admin] = await Promise.all([currentProfile(user.id), activeDays(user.id, 60, clock.date), isAdmin(user)]);
  const lvl = levelFor(profile.xp);
  const streak = streakFrom(days, clock.date);
  return (
    <LangProvider lang={profile.lang}>
    <TodayProvider today={clock.date}>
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
      <ProposalBar />
      <AiCursor />
      <CoachTimer />
      <TimezoneSync current={profile.timezone} />
      <PendingSync />
      <ActivityTracker />
    </Shell>
    </TodayProvider>
    </LangProvider>
  );
}

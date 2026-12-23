import { notFound } from "next/navigation";
import { currentProfile, requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { LangProvider } from "@/lib/i18n-client";
import { getSession, goalLibrary } from "@/server/data";
import { lessonInsights } from "@/server/lesson-insights";
import { LessonMode } from "./lesson-mode";
import { ActivityTracker } from "@/components/shell/activity-tracker";

export const generateMetadata = pageTitle("Session");
export const dynamic = "force-dynamic";

export default async function LessonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ quick?: string }> }) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [row, profile] = await Promise.all([getSession(user.id, id), currentProfile(user.id)]);
  if (!row) notFound();
  // Live comments about this person (their notes, chats, progress): never allowed to break the lesson.
  const [lib, insights] = await Promise.all([goalLibrary(user.id, row.s.goalId), lessonInsights(user.id, id, profile.lang).catch(() => [])]);
  // "I only have 10 minutes": the same lesson, squeezed (only when it is longer than that).
  const quick = sp.quick === "10" && row.s.minutes > 10 ? 10 : undefined;
  return (
    <LangProvider lang={profile.lang}>
      <LessonMode row={row} quick={quick} library={lib.library} weeks={lib.weeks} insights={insights} />
      <ActivityTracker />
    </LangProvider>
  );
}

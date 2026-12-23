import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { translate } from "@/lib/i18n";
import { currentProfile, requireUser } from "@/lib/session";
import { goalDetail } from "@/server/data";
import { withEssentials } from "@/server/coach/essentials";
import { hasCalendarAccess } from "@/server/google/sync";
import { GoalView } from "./goal-view";

export const dynamic = "force-dynamic";

// One goal query per request, shared by the tab title and the page.
const loadGoal = cache((userId: string, id: string) => goalDetail(userId, id));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const user = await requireUser();
  const { id } = await params;
  const detail = await loadGoal(user.id, id);
  return { title: translate(detail ? detail.goal.hobby : "Hobby", (await currentProfile(user.id)).lang) };
}

export default async function GoalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; calendar?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const [detail, google, profile] = await Promise.all([loadGoal(user.id, id), hasCalendarAccess(user.id).catch(() => false), currentProfile(user.id)]);
  if (!detail) notFound();
  // The checked go-to resources (Lichess for chess…) lead the library, also for plans made before they existed.
  if (detail.goal.libraryAt) detail.goal.library = withEssentials(detail.goal.hobby, detail.goal.library, profile.lang);
  return <GoalView detail={detail} fresh={sp.new === "1"} openCalendar={sp.calendar === "1" || sp.calendar === "open"} google={google} />;
}

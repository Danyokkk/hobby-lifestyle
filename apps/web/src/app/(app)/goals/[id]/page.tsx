import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { goalDetail } from "@/server/data";
import { hasCalendarAccess } from "@/server/google/sync";
import { GoalView } from "./goal-view";

export const dynamic = "force-dynamic";

export default async function GoalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; calendar?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const [detail, google] = await Promise.all([goalDetail(user.id, id), hasCalendarAccess(user.id).catch(() => false)]);
  if (!detail) notFound();
  return <GoalView detail={detail} fresh={sp.new === "1"} calendarJustConnected={sp.calendar === "1"} google={google} />;
}

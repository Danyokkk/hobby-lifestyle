import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { goalDetail } from "@/server/data";
import { GoalView } from "./goal-view";

export const dynamic = "force-dynamic";

export default async function GoalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const detail = await goalDetail(user.id, id);
  if (!detail) notFound();
  return <GoalView detail={detail} fresh={sp.new === "1"} />;
}

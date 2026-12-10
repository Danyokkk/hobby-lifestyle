import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getSession } from "@/server/data";
import { LessonMode } from "./lesson-mode";

export const metadata = { title: "Lesson" };
export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const row = await getSession(user.id, id);
  if (!row) notFound();
  return <LessonMode row={row} />;
}

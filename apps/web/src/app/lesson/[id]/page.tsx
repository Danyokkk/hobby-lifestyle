import { notFound } from "next/navigation";
import { currentProfile, requireUser } from "@/lib/session";
import { LangProvider } from "@/lib/i18n-client";
import { getSession } from "@/server/data";
import { LessonMode } from "./lesson-mode";

export const metadata = { title: "Lesson" };
export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [row, profile] = await Promise.all([getSession(user.id, id), currentProfile(user.id)]);
  if (!row) notFound();
  return (
    <LangProvider lang={profile.lang}>
      <LessonMode row={row} />
    </LangProvider>
  );
}

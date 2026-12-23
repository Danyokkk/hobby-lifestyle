import { headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { sessionsBetween } from "@/server/data";
import { userClock } from "@/server/clock";
import { rescheduleMissed } from "@/server/reschedule";
import { currentProfile } from "@/lib/session";
import { goalsOf } from "@/server/data";
import { addDays, weekStart } from "@/lib/utils";
import { NoHobby } from "@/components/app/no-hobby";
import { CalendarView } from "./calendar-view";

export const generateMetadata = pageTitle("Plan");

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ date?: string; view?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const clock = await userClock(user.id);
  await rescheduleMissed(user.id).catch(() => 0);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : clock.date;
  // A phone starts with the list; a week needs the width of a bigger screen.
  const phone = /iPhone|Android.+Mobile/i.test((await headers()).get("user-agent") ?? "");
  const view = (["day", "week", "month", "agenda"].includes(sp.view ?? "") ? sp.view : phone ? "agenda" : "week") as "day" | "week" | "month" | "agenda";
  const first = `${date.slice(0, 7)}-01`;
  const from = addDays(weekStart(first), -7);
  const to = addDays(from, 7 * 8);
  const [rows, profile, goals] = await Promise.all([sessionsBetween(user.id, from, to), currentProfile(user.id), goalsOf(user.id)]);
  if (!goals.length && !rows.length) return <NoHobby lang={profile.lang} />;
  return (
    <CalendarView
      rows={rows}
      date={date}
      view={view}
      free={profile.freeSlots}
      minutes={profile.sessionMinutes}
      goals={goals.map((g) => ({ id: g.id, hobby: g.hobby, emoji: g.emoji }))}
    />
  );
}

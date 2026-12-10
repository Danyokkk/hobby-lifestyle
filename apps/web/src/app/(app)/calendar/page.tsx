import { requireUser } from "@/lib/session";
import { sessionsBetween } from "@/server/data";
import { addDays, isoDate, weekStart } from "@/lib/utils";
import { CalendarView } from "./calendar-view";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ date?: string; view?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : isoDate();
  const view = (["day", "week", "month", "agenda"].includes(sp.view ?? "") ? sp.view : "week") as "day" | "week" | "month" | "agenda";
  const first = `${date.slice(0, 7)}-01`;
  const from = addDays(weekStart(first), -7);
  const to = addDays(from, 7 * 8);
  const rows = await sessionsBetween(user.id, from, to);
  return <CalendarView rows={rows} date={date} view={view} />;
}

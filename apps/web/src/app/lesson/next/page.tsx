import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { dashboard } from "@/server/data";

export const dynamic = "force-dynamic";

/**
 * One link to "my next practice", for the home-screen shortcuts and the command menu: today's planned
 * session, else the next one; ?quick=10 opens its 10-minute version. Nothing planned: Today.
 */
export default async function NextLesson({ searchParams }: { searchParams: Promise<{ quick?: string }> }) {
  const user = await requireUser();
  const [d, sp] = await Promise.all([dashboard(user.id), searchParams]);
  const s = (d.today.find((r) => r.s.status === "planned") ?? d.next)?.s;
  if (!s) redirect("/today");
  redirect(`/lesson/${s.id}${sp.quick === "10" ? "?quick=10" : ""}`);
}

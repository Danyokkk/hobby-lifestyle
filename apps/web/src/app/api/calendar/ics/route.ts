import { and, asc, eq, gte, ne } from "drizzle-orm";
import { db, goal, practice, profile } from "@hobby/db";
import { BRAND } from "@hobby/config";
import { currentUser } from "@/lib/session";
import { buildIcs } from "@/server/ics";
import { isoDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function safeZone(tz: string | undefined): string {
  try {
    if (tz) new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz || "UTC";
  } catch {
    return "UTC";
  }
}

/** Download the plan (one goal with ?goal=, or every active goal) for Apple Calendar, Outlook and others. */
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return new Response("Sign in first.", { status: 401 });
  const goalId = new URL(req.url).searchParams.get("goal");
  const [p] = await db().select({ tz: profile.timezone }).from(profile).where(eq(profile.userId, u.id));
  const rows = await db()
    .select({ s: practice, g: { hobby: goal.hobby, emoji: goal.emoji, target: goal.target } })
    .from(practice)
    .innerJoin(goal, eq(goal.id, practice.goalId))
    .where(and(eq(practice.userId, u.id), eq(goal.status, "active"), ne(practice.status, "skipped"), gte(practice.date, isoDate()), ...(goalId ? [eq(goal.id, goalId)] : [])))
    .orderBy(asc(practice.date), asc(practice.start));
  if (goalId && !rows.length) {
    const [g] = await db().select({ id: goal.id }).from(goal).where(and(eq(goal.id, goalId), eq(goal.userId, u.id)));
    if (!g) return new Response("Not found.", { status: 404 });
  }
  const name = goalId && rows[0] ? `${rows[0].g.hobby}: ${rows[0].g.target}` : BRAND.name;
  const ics = buildIcs(
    rows.map(({ s, g }) => ({ id: s.id, date: s.date, start: s.start, minutes: s.minutes, title: s.title, detail: s.detail, hobby: g.hobby, emoji: g.emoji, steps: s.steps })),
    safeZone(p?.tz),
    name,
  );
  const file = (goalId && rows[0] ? rows[0].g.hobby : "hobby-lifestyle").toLowerCase().replace(/[^a-z0-9]+/g, "-") || "plan";
  return new Response(ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${file}-plan.ics"`,
      "cache-control": "no-store",
    },
  });
}

import { eq, inArray } from "drizzle-orm";
import { activity, assistantMessage, db, goal, habit, habitLog, milestone, notification, practice, profile, skill, xpEvent } from "@hobby/db";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Everything Hobby Lifestyle keeps about you, as one JSON file. */
export async function GET() {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const goals = await db().select().from(goal).where(eq(goal.userId, u.id));
  const goalIds = goals.map((g) => g.id);
  const habits = await db().select().from(habit).where(eq(habit.userId, u.id));
  const out = {
    exportedAt: new Date().toISOString(),
    account: { name: u.name, email: u.email },
    profile: (await db().select().from(profile).where(eq(profile.userId, u.id)))[0] ?? null,
    goals,
    milestones: goalIds.length ? await db().select().from(milestone).where(inArray(milestone.goalId, goalIds)) : [],
    sessions: await db().select().from(practice).where(eq(practice.userId, u.id)),
    skills: await db().select().from(skill).where(eq(skill.userId, u.id)),
    habits,
    habitLog: habits.length ? await db().select().from(habitLog).where(inArray(habitLog.habitId, habits.map((h) => h.id))) : [],
    xp: await db().select().from(xpEvent).where(eq(xpEvent.userId, u.id)),
    assistantMessages: await db().select().from(assistantMessage).where(eq(assistantMessage.userId, u.id)),
    notifications: await db().select().from(notification).where(eq(notification.userId, u.id)),
    activity: await db().select().from(activity).where(eq(activity.userId, u.id)),
  };
  return new Response(JSON.stringify(out, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="hobby-lifestyle-export.json"` },
  });
}

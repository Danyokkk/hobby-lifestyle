import { and, eq } from "drizzle-orm";
import { db, goal } from "@hobby/db";
import { currentUser } from "@/lib/session";
import { ensureLibrary } from "@/server/coach/library";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Builds (or rebuilds with ?refresh=1) the goal's library of free courses and tutorials. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const [g] = await db().select({ id: goal.id }).from(goal).where(and(eq(goal.id, id), eq(goal.userId, u.id)));
  if (!g) return Response.json({ error: "Not found." }, { status: 404 });
  const force = new URL(req.url).searchParams.get("refresh") === "1";
  const items = await ensureLibrary(g.id, { force });
  return Response.json({ items });
}

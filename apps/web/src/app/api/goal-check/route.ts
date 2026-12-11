import { z } from "zod";
import { currentUser, currentProfile } from "@/lib/session";
import { checkGoal } from "@/server/planner/check";

export const dynamic = "force-dynamic";

const body = z.object({
  hobby: z.string().trim().min(1).max(40),
  target: z.string().trim().max(200).optional(),
});

/** The wizard asks here before it moves on: is this a hobby (and a goal) a plan can be built for? */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ verdict: "invalid", reason: "too_short", message: "", suggestions: [], by: "rules" });
  const lang = await currentProfile(u.id).then((p) => p.lang).catch(() => "en");
  return Response.json(await checkGoal(parsed.data.hobby, parsed.data.target, { lang }));
}

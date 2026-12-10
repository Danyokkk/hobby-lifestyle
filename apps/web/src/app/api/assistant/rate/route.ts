import { z } from "zod";
import { currentUser } from "@/lib/session";
import { rateMessage } from "@/server/assistant/chat";

export const dynamic = "force-dynamic";

const body = z.object({ messageId: z.string().max(60), rating: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Bad rating." }, { status: 400 });
  await rateMessage(u.id, parsed.data.messageId, parsed.data.rating);
  return Response.json({ ok: true });
}

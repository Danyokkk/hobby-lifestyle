import { z } from "zod";
import { currentUser } from "@/lib/session";
import { notifications } from "@/server/notifications";
import { markRead, storedNotices, unreadCount } from "@/server/notify";

export const dynamic = "force-dynamic";

/** The bell: what needs you now (live) and stored updates (sign-ins, achievements, announcements). */
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const url = new URL(req.url);
  const before = url.searchParams.get("before") ?? undefined;
  const limit = Number(url.searchParams.get("limit") ?? 20) || 20;
  if (url.searchParams.get("only") === "updates") return Response.json({ updates: await storedNotices(u.id, limit, before) });
  const [items, updates, unread] = await Promise.all([notifications(u.id), storedNotices(u.id, limit), unreadCount(u.id)]);
  return Response.json({ items, updates, unread }, { headers: { "cache-control": "no-store" } });
}

const read = z.object({ read: z.union([z.literal("all"), z.array(z.string().max(60)).max(100)]) });

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = read.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request." }, { status: 400 });
  await markRead(u.id, parsed.data.read);
  return Response.json({ ok: true, unread: await unreadCount(u.id) });
}

import { currentUser } from "@/lib/session";
import { notifications } from "@/server/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json({ items: await notifications(u.id) });
}

import { z } from "zod";
import { currentUser } from "@/lib/session";
import { logActivity, pagePattern, requestMeta } from "@/server/activity";
import { allow } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

/** Pages opened in the app, sent in small batches by the shell (see ActivityTracker). */
const body = z.object({
  pages: z
    .array(z.object({ path: z.string().min(1).max(300), ms: z.number().int().min(0).max(24 * 3600_000), cont: z.boolean().optional() }))
    .min(1)
    .max(30),
});

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return new Response(null, { status: 204 });
  if (!allow(`activity:${u.id}`, 60, 60_000)) return new Response(null, { status: 204 });
  let parsed;
  try {
    parsed = body.safeParse(JSON.parse(await req.text()));
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!parsed.success) return new Response(null, { status: 400 });
  const meta = await requestMeta();
  for (const p of parsed.data.pages) {
    if (!p.path.startsWith("/")) continue;
    const { name, id } = pagePattern(p.path);
    logActivity(u.id, "page", name, { ...(id ? { id } : {}), ms: p.ms, ...(p.cont ? { cont: true } : {}) }, { device: meta.device });
  }
  return new Response(null, { status: 204 });
}

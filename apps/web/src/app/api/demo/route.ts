import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, user } from "@hobby/db";
import { auth } from "@/lib/auth";
import { seedDemo } from "@/server/demo";
import { allow, clientIp } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

const NAMES = ["Alex", "Sam", "Maya", "Leo", "Nika", "Ari"];

/** One click: a fresh demo account with history, signed in. Removed automatically after 7 days. */
export async function POST(req: Request) {
  // Generous for a room full of people on one Wi-Fi, but not an open tap for bots.
  // (Local development and CI run the test suite, which opens many demos: the cap is for the real site.)
  const cap = Number(process.env.DEMO_PER_HOUR) || (process.env.NODE_ENV === "production" ? 30 : 1000);
  if (!allow(`demo:${clientIp(req.headers)}`, cap, 60 * 60_000))
    return Response.json({ error: "Too many demo accounts from this network. Try again later." }, { status: 429 });
  const name = NAMES[Math.floor(Math.random() * NAMES.length)]!;
  const email = `demo-${randomBytes(6).toString("hex")}@demo.hobby.local`;
  const password = randomBytes(18).toString("base64url");
  let id: string | undefined;
  try {
    const res = await auth().api.signUpEmail({
      body: { name, email, password },
      headers: req.headers,
      asResponse: true,
    });
    if (!res.ok) return Response.json({ error: "Could not create the demo." }, { status: 500 });
    const json = (await res.clone().json()) as { user?: { id: string } };
    id = json.user?.id;
    if (!id) return Response.json({ error: "Could not create the demo." }, { status: 500 });
    await db().update(user).set({ isDemo: true, emailVerified: true }).where(eq(user.id, id));
    await seedDemo(id);
    // Sign in again so the session cookie already knows this is a demo account.
    const fresh = await auth().api.signInEmail({ body: { email, password }, headers: req.headers, asResponse: true });
    const out = Response.json({ ok: true, redirect: "/today" });
    for (const c of (fresh.ok ? fresh : res).headers.getSetCookie()) out.headers.append("set-cookie", c);
    return out;
  } catch (err) {
    console.error("[demo] could not create a demo account:", err instanceof Error ? err.message : err);
    // Leave nothing half-made behind.
    if (id) await db().delete(user).where(eq(user.id, id)).catch(() => {});
    return Response.json({ error: "Could not create the demo. Try again." }, { status: 500 });
  }
}

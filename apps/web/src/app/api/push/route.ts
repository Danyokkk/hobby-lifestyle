import { currentUser } from "@/lib/session";
import { pushPublicKey, sendToUser, subscribe, unsubscribe, type PushJson } from "@/server/push";
import { translate } from "@/lib/i18n";
import { currentProfile } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The public key a browser needs to subscribe. */
export async function GET() {
  return Response.json({ publicKey: await pushPublicKey() });
}

/** Turn reminders on for this device: { subscription }, or { test: true } to send a test now. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { subscription?: PushJson; test?: boolean };
  if (body.subscription?.endpoint && body.subscription.keys?.p256dh && body.subscription.keys.auth) {
    await subscribe(u.id, body.subscription, req.headers.get("user-agent") ?? "");
  }
  if (body.test) {
    const lang = (await currentProfile(u.id)).lang;
    const sent = await sendToUser(u.id, {
      title: translate("Reminders are on", lang),
      body: translate("You will hear from your coach 15 minutes before each session.", lang),
      url: "/today",
      tag: "test",
    });
    return Response.json({ ok: true, sent });
  }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (endpoint) await unsubscribe(u.id, endpoint);
  return Response.json({ ok: true });
}

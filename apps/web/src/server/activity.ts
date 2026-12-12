import "server-only";
import { headers } from "next/headers";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { activity, db, newId, notification, user } from "@hobby/db";
import { deviceOf, methodOf, shortIp } from "@/lib/device";
import { clientIp } from "./rate-limit";

/**
 * The activity log: what each person does in the app, tied to their account. Sign-ins and sign-ups (how,
 * on which device, shortened IP), pages opened and actions taken. It feeds the admin panel (feed,
 * statistics, what to improve) and the coach's picture of their week. Fire and forget: logging never
 * slows down or breaks the app. Kept 90 days; removed with the account.
 */
export type ActivityKind = "sign_in" | "sign_up" | "sign_out" | "page" | "action";
type Props = Record<string, string | number | boolean>;

const KEEP_DAYS = 90;

function cleanProps(props: Props): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(props).slice(0, 12)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 80);
  }
  return out;
}

export function logActivity(userId: string, kind: ActivityKind, name: string, props: Props = {}, meta?: { device?: string | null; ip?: string | null }) {
  void db()
    .insert(activity)
    .values({ id: newId("act"), userId, kind, name: name.slice(0, 120), props: cleanProps(props), device: meta?.device ?? null, ip: meta?.ip ?? null })
    .catch((err: unknown) => console.warn("[activity]", err instanceof Error ? err.message : err));
}

/** The device and shortened address of the current request (empty outside a request). */
export async function requestMeta(): Promise<{ device: string | null; ip: string | null }> {
  try {
    const h = await headers();
    return { device: deviceOf(h.get("user-agent")), ip: shortIp(clientIp(h)) };
  } catch {
    return { device: null, ip: null };
  }
}

/** An action someone took (from a server action or route), with the device it came from. */
export async function logAction(userId: string, name: string, props: Props = {}) {
  logActivity(userId, "action", name, props, { device: (await requestMeta()).device });
}

/** Pages: ids become [id], so statistics group "/goals/abc" and "/goals/xyz" together. */
export function pagePattern(path: string): { name: string; id?: string } {
  const clean = path.split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";
  const m = /^\/(goals|lesson|share)\/([^/]+)(.*)$/.exec(clean);
  if (m && m[2] !== "new") return { name: `/${m[1]}/[id]${m[3]}`.slice(0, 120), id: m[2]!.slice(0, 40) };
  return { name: clean.slice(0, 120) };
}

/**
 * Called by the auth library when a session opens: logs the sign-in (or sign-up) and, when it comes from a
 * device and network this account has not used before, leaves a security notification.
 */
export async function recordSignIn(session: { id: string; userId: string; userAgent?: string | null; ipAddress?: string | null; signInMethod?: unknown }) {
  const [u] = await db().select({ email: user.email, createdAt: user.createdAt, isDemo: user.isDemo }).from(user).where(eq(user.id, session.userId));
  if (!u) return;
  const method = typeof session.signInMethod === "string" ? session.signInMethod : methodOf(null, null, u.email);
  const device = deviceOf(session.userAgent);
  const ip = shortIp(session.ipAddress);
  const fresh = Date.now() - u.createdAt.getTime() < 120_000;
  if (fresh) {
    // A demo signs up and then signs in again a moment later: one sign-up is enough.
    const [already] = await db().select({ id: activity.id }).from(activity).where(and(eq(activity.userId, session.userId), eq(activity.kind, "sign_up"))).limit(1);
    if (!already) logActivity(session.userId, "sign_up", method, {}, { device, ip });
    return;
  }
  const seen = await db()
    .select({ device: activity.device, ip: activity.ip })
    .from(activity)
    .where(and(eq(activity.userId, session.userId), sql`${activity.kind} in ('sign_in', 'sign_up')`, gte(activity.at, new Date(Date.now() - KEEP_DAYS * 86_400_000))))
    .orderBy(desc(activity.at))
    .limit(50);
  logActivity(session.userId, "sign_in", method, {}, { device, ip });
  const known = seen.some((s) => s.device === device && s.ip === ip);
  if (seen.length && !known && method !== "demo") {
    const { notify } = await import("./notify");
    await notify(session.userId, { kind: "security", key: `signin-${session.id}`, href: "/settings", data: { type: "signin", device, method, ip: ip ?? "" } });
  }
}

/** Their own recent sign-ins, for Settings: when, how, and from which device. */
export async function recentSignIns(userId: string, limit = 6) {
  const rows = await db()
    .select({ id: activity.id, kind: activity.kind, method: activity.name, device: activity.device, ip: activity.ip, at: activity.at })
    .from(activity)
    .where(and(eq(activity.userId, userId), sql`${activity.kind} in ('sign_in', 'sign_up')`))
    .orderBy(desc(activity.at))
    .limit(limit);
  return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
}

/** For the coach: what they did in the app over the last 7 days, in a line or two. */
export async function activitySummary(userId: string): Promise<string> {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const rows = await db()
    .select({ kind: activity.kind, name: activity.name, n: sql<number>`count(*)::int`, days: sql<number>`count(distinct date_trunc('day', ${activity.at}))::int` })
    .from(activity)
    .where(and(eq(activity.userId, userId), gte(activity.at, since)))
    .groupBy(activity.kind, activity.name);
  if (!rows.length) return "";
  const [d] = await db()
    .select({ days: sql<number>`count(distinct date_trunc('day', ${activity.at}))::int` })
    .from(activity)
    .where(and(eq(activity.userId, userId), gte(activity.at, since)));
  const pages = rows
    .filter((r) => r.kind === "page")
    .sort((a, b) => b.n - a.n)
    .slice(0, 5)
    .map((r) => `${r.name} ${r.n}x`);
  const actions = rows
    .filter((r) => r.kind === "action")
    .sort((a, b) => b.n - a.n)
    .slice(0, 8)
    .map((r) => `${r.name.replace(/_/g, " ")} ${r.n}x`);
  return `In the app over the last 7 days: active ${d?.days ?? 0} of 7 days${pages.length ? `; opened ${pages.join(", ")}` : ""}${actions.length ? `; did: ${actions.join(", ")}` : ""}.`;
}

/** Removes activity older than 90 days, and read notifications older than 90 days. */
export async function pruneActivity(): Promise<number> {
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000);
  const gone = await db().delete(activity).where(lt(activity.at, cutoff)).returning({ id: activity.id });
  await db()
    .delete(notification)
    .where(and(lt(notification.createdAt, cutoff), sql`${notification.readAt} is not null`));
  return gone.length;
}

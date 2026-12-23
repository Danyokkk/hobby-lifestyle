import "server-only";
import { and, eq, gte, inArray, lte, or } from "drizzle-orm";
import { env } from "@hobby/config/env";
import { account, db, goal, googleLink, practice, profile } from "@hobby/db";
import { addDays, isoDate, minutesToTime, timeToMinutes } from "@/lib/utils";

const API = "https://www.googleapis.com/calendar/v3";
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";

export class GoogleError extends Error {
  constructor(
    message: string,
    public reason = "",
    public status = 0,
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ Tokens */

async function googleAccount(userId: string) {
  const [a] = await db().select().from(account).where(and(eq(account.userId, userId), eq(account.providerId, "google")));
  return a ?? null;
}

export async function hasCalendarAccess(userId: string) {
  const a = await googleAccount(userId);
  return Boolean(a?.refreshToken && (a.scope ?? "").includes(CALENDAR_SCOPE));
}

async function accessToken(userId: string): Promise<string> {
  const a = await googleAccount(userId);
  if (!a?.refreshToken) throw new GoogleError("Google Calendar is not connected.", "reconnect");
  if (a.accessToken && a.accessTokenExpiresAt && a.accessTokenExpiresAt.getTime() > Date.now() + 60_000) return a.accessToken;
  const e = env();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: e.GOOGLE_CLIENT_ID, client_secret: e.GOOGLE_CLIENT_SECRET, refresh_token: a.refreshToken, grant_type: "refresh_token" }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !json.access_token) throw new GoogleError("Google asked to connect again.", json.error === "invalid_grant" ? "reconnect" : "token", res.status);
  await db()
    .update(account)
    .set({ accessToken: json.access_token, accessTokenExpiresAt: new Date(Date.now() + (json.expires_in ?? 3600) * 1000) })
    .where(eq(account.id, a.id));
  return json.access_token;
}

async function call<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; errors?: { reason?: string }[]; status?: string } };
  if (!res.ok) {
    const reason = json.error?.errors?.[0]?.reason ?? json.error?.status ?? "";
    throw new GoogleError(json.error?.message ?? `Google Calendar answered ${res.status}`, reason, res.status);
  }
  return json;
}

/* ------------------------------------------------------------------ Events */

type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
};

/** "2026-12-11T19:00:00+02:00" in a time zone -> local date and HH:MM there. */
function localParts(dateTime: string, tz: string) {
  const d = new Date(dateTime);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

function eventBody(s: typeof practice.$inferSelect, g: { hobby: string; emoji: string }, tz: string) {
  const end = timeToMinutes(s.start) + s.minutes;
  const endDate = end >= 1440 ? addDays(s.date, 1) : s.date;
  const steps = s.steps.map((x) => `• ${x.title} (${x.minutes} min)`).join("\n");
  return {
    summary: `${s.status === "done" ? "Done · " : ""}${s.title} · ${g.hobby}`,
    description: `${g.hobby} · week ${s.week}${s.detail ? `\n${s.detail}` : ""}${steps ? `\n\n${steps}` : ""}\n\nStart the session: ${env().PUBLIC_URL}/lesson/${s.id}`,
    start: { dateTime: `${s.date}T${s.start}:00`, timeZone: tz },
    end: { dateTime: `${endDate}T${minutesToTime(end)}:00`, timeZone: tz },
    colorId: s.status === "done" ? "2" : "6",
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 15 }] },
    extendedProperties: { private: { hlSessionId: s.id } },
    transparency: "opaque",
  };
}

/* ------------------------------------------------------------------ Busy times */

const FREEBUSY_SCOPE = "https://www.googleapis.com/auth/calendar.freebusy";

/**
 * Times the person is busy in their main Google Calendar (meetings, classes, work), as local
 * date + start + minutes, so new plans are scheduled around them. Empty when not connected.
 */
export async function googleBusy(userId: string, from: string, to: string, tz: string): Promise<{ date: string; start: string; minutes: number }[]> {
  const a = await googleAccount(userId);
  if (!a?.refreshToken || !(a.scope ?? "").includes(FREEBUSY_SCOPE)) return [];
  const token = await accessToken(userId);
  const out: { date: string; start: string; minutes: number }[] = [];
  // Google answers at most a few months per request: ask in 8-week pieces.
  for (let chunk = from; chunk <= to; chunk = addDays(chunk, 56)) {
    const end = addDays(chunk, 56) < to ? addDays(chunk, 56) : addDays(to, 1);
    const r = await call<{ calendars?: Record<string, { busy?: { start: string; end: string }[] }> }>(token, "POST", "/freeBusy", {
      timeMin: new Date(`${chunk}T00:00:00Z`).toISOString(),
      timeMax: new Date(new Date(`${end}T00:00:00Z`).getTime() + 86400_000).toISOString(),
      timeZone: tz,
      items: [{ id: "primary" }],
    });
    for (const b of r.calendars?.primary?.busy ?? []) {
      let s = localParts(b.start, tz);
      const e = localParts(b.end, tz);
      // Split across midnight so each piece belongs to one local day.
      for (let guard = 0; guard < 62 && s.date <= e.date; guard++) {
        const startMin = timeToMinutes(s.time);
        const endMin = s.date === e.date ? timeToMinutes(e.time) : 24 * 60;
        if (endMin > startMin) out.push({ date: s.date, start: s.time, minutes: endMin - startMin });
        s = { date: addDays(s.date, 1), time: "00:00" };
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ Sync */

// One set per process, kept on globalThis: the background jobs and the server actions are bundled
// separately, and two syncs at once would create the same Google event twice.
const store = globalThis as unknown as { __hobbySyncing?: Set<string> };
const syncing = (store.__hobbySyncing ??= new Set<string>());

export async function ensureLink(userId: string) {
  const [link] = await db().select().from(googleLink).where(eq(googleLink.userId, userId));
  if (link) return link;
  const a = await googleAccount(userId);
  const [created] = await db().insert(googleLink).values({ userId, email: a?.accountId ? "" : "" }).onConflictDoNothing().returning();
  return created ?? (await db().select().from(googleLink).where(eq(googleLink.userId, userId)))[0]!;
}

/**
 * Two-way sync for one user:
 * 1. pull: events changed in Google (moved, deleted) update the plan;
 * 2. push: new or changed sessions are written to the "Hobby Lifestyle" calendar;
 * 3. tidy: events whose session or goal no longer exists are removed.
 */
export async function syncUser(userId: string): Promise<{ pushed: number; pulled: number; removed: number } | null> {
  if (syncing.has(userId)) return null;
  if (!(await hasCalendarAccess(userId))) return null;
  syncing.add(userId);
  const counts = { pushed: 0, pulled: 0, removed: 0 };
  try {
    const link = await ensureLink(userId);
    await db().update(googleLink).set({ status: "syncing" }).where(eq(googleLink.userId, userId));
    const token = await accessToken(userId);
    const [p] = await db().select({ tz: profile.timezone }).from(profile).where(eq(profile.userId, userId));
    const tz = p?.tz && p.tz !== "UTC" ? p.tz : "Europe/Nicosia";

    // The calendar of our own (created once; recreated if the user deleted it in Google).
    let calendarId = link.calendarId;
    if (calendarId) {
      try {
        await call(token, "GET", `/calendars/${encodeURIComponent(calendarId)}`);
      } catch (e) {
        if (e instanceof GoogleError && (e.status === 404 || e.status === 410)) calendarId = "";
        else throw e;
      }
    }
    if (!calendarId) {
      const cal = await call<{ id: string }>(token, "POST", "/calendars", { summary: "Hobby Lifestyle", description: "Practice sessions planned by Hobby Lifestyle. Move or delete an event here and the plan follows.", timeZone: tz });
      calendarId = cal.id;
      await db().update(googleLink).set({ calendarId, syncToken: "" }).where(eq(googleLink.userId, userId));
      await db().update(practice).set({ gcalEventId: null }).where(eq(practice.userId, userId));
      link.syncToken = "";
    }
    const cal = encodeURIComponent(calendarId);

    // 1. Pull changes made in Google.
    let pageToken = "";
    let nextSync = "";
    let syncToken = link.syncToken;
    const seen: GEvent[] = [];
    for (let guard = 0; guard < 20; guard++) {
      const q = new URLSearchParams({ maxResults: "250", showDeleted: "true", singleEvents: "true" });
      if (syncToken) q.set("syncToken", syncToken);
      if (pageToken) q.set("pageToken", pageToken);
      let page: { items?: GEvent[]; nextPageToken?: string; nextSyncToken?: string };
      try {
        page = await call(token, "GET", `/calendars/${cal}/events?${q}`);
      } catch (e) {
        if (e instanceof GoogleError && e.status === 410 && syncToken) {
          syncToken = "";
          pageToken = "";
          continue; // sync token expired: one full read
        }
        throw e;
      }
      seen.push(...(page.items ?? []));
      if (page.nextPageToken) pageToken = page.nextPageToken;
      else {
        nextSync = page.nextSyncToken ?? "";
        break;
      }
    }
    // Our events carry hlSessionId; events made by Hobby Lifestyle 1.0 carry hl_session and are
    // matched by their event id (imported sessions keep it in gcalEventId).
    // Deleted events come back from an incremental read with little more than id and status, so a
    // cancelled event counts as ours too and is matched by its event id below.
    const ours = seen.filter((e) => e.status === "cancelled" || e.extendedProperties?.private?.hlSessionId || e.extendedProperties?.private?.hl_session);
    const since = link.lastSyncAt?.getTime() ?? 0;
    const ids = ours.map((e) => e.extendedProperties?.private?.hlSessionId).filter((x): x is string => Boolean(x));
    const eventIds = ours.map((e) => e.id);
    const rows = ours.length
      ? await db()
          .select()
          .from(practice)
          .where(and(eq(practice.userId, userId), or(ids.length ? inArray(practice.id, ids) : undefined, inArray(practice.gcalEventId, eventIds))))
      : [];
    const byId = new Map(rows.map((r) => [r.id, r]));
    const byEvent = new Map(rows.filter((r) => r.gcalEventId).map((r) => [r.gcalEventId!, r]));
    for (const ev of ours) {
      const sid = ev.extendedProperties?.private?.hlSessionId;
      const s = (sid ? byId.get(sid) : undefined) ?? byEvent.get(ev.id);
      if (ev.status === "cancelled") {
        // Deleted in Google: a planned session leaves the plan (done ones stay as history).
        if (s && s.status === "planned" && s.gcalEventId === ev.id) {
          await db().delete(practice).where(eq(practice.id, s.id));
          counts.pulled++;
        }
        continue;
      }
      if (!s) {
        await call(token, "DELETE", `/calendars/${cal}/events/${ev.id}`).catch(() => {});
        counts.removed++;
        continue;
      }
      // Changed here since the last sync (moved in the app a moment ago): the app's time wins and is pushed below.
      if (s.updatedAt.getTime() > since) continue;
      if (ev.start?.dateTime && ev.end?.dateTime) {
        const a = localParts(ev.start.dateTime, tz);
        const b = localParts(ev.end.dateTime, tz);
        const minutes = Math.max(5, Math.round((new Date(ev.end.dateTime).getTime() - new Date(ev.start.dateTime).getTime()) / 60000));
        if (a.date !== s.date || a.time !== s.start || minutes !== s.minutes) {
          await db().update(practice).set({ date: a.date, start: a.time, minutes, gcalEventId: ev.id }).where(eq(practice.id, s.id));
          counts.pulled++;
          void b;
        }
      }
    }

    // 2. Push sessions (active goals, from a week ago to three months ahead).
    const from = addDays(isoDate(), -7);
    const to = addDays(isoDate(), 92);
    const sessions = await db()
      .select({ s: practice, g: { hobby: goal.hobby, emoji: goal.emoji, status: goal.status } })
      .from(practice)
      .innerJoin(goal, eq(goal.id, practice.goalId))
      .where(and(eq(practice.userId, userId), gte(practice.date, from), lte(practice.date, to)));
    for (const { s, g } of sessions) {
      const wanted = g.status === "active" && s.status !== "skipped";
      if (!wanted) {
        if (s.gcalEventId) {
          await call(token, "DELETE", `/calendars/${cal}/events/${s.gcalEventId}`).catch(() => {});
          await db().update(practice).set({ gcalEventId: null }).where(eq(practice.id, s.id));
          counts.removed++;
        }
        continue;
      }
      if (!s.gcalEventId) {
        const ev = await call<{ id: string }>(token, "POST", `/calendars/${cal}/events`, eventBody(s, g, tz));
        await db().update(practice).set({ gcalEventId: ev.id }).where(eq(practice.id, s.id));
        counts.pushed++;
      } else if (s.updatedAt.getTime() > since) {
        try {
          await call(token, "PATCH", `/calendars/${cal}/events/${s.gcalEventId}`, eventBody(s, g, tz));
          counts.pushed++;
        } catch (e) {
          if (e instanceof GoogleError && (e.status === 404 || e.status === 410)) {
            const ev = await call<{ id: string }>(token, "POST", `/calendars/${cal}/events`, eventBody(s, g, tz));
            await db().update(practice).set({ gcalEventId: ev.id }).where(eq(practice.id, s.id));
          } else throw e;
        }
      }
    }

    // Our own writes come back in the next change feed; read past them so they are not "changes".
    if (counts.pushed || counts.removed) {
      let t = nextSync;
      for (let guard = 0; guard < 10 && t; guard++) {
        const page = await call<{ nextPageToken?: string; nextSyncToken?: string }>(token, "GET", `/calendars/${cal}/events?${new URLSearchParams({ syncToken: t, maxResults: "250", showDeleted: "true" })}`).catch(() => null);
        if (!page) break;
        t = page.nextSyncToken ?? t;
        if (!page.nextPageToken) break;
      }
      nextSync = t;
    }
    await db().update(googleLink).set({ calendarId, syncToken: nextSync, status: "ok", lastError: "", lastSyncAt: new Date() }).where(eq(googleLink.userId, userId));
    return counts;
  } catch (e) {
    const err = e instanceof GoogleError ? e : new GoogleError(e instanceof Error ? e.message : "Sync failed");
    const status = ["accessNotConfigured", "SERVICE_DISABLED"].includes(err.reason) ? "setup" : err.reason === "reconnect" || err.status === 401 || err.reason === "insufficientPermissions" ? "reconnect" : "error";
    await db().update(googleLink).set({ status, lastError: err.message.slice(0, 300) }).where(eq(googleLink.userId, userId));
    return null;
  } finally {
    syncing.delete(userId);
  }
}

export async function syncEveryone() {
  const links = await db().select({ userId: googleLink.userId }).from(googleLink).where(inArray(googleLink.status, ["ok", "error", "syncing"]));
  for (const l of links) await syncUser(l.userId);
}

export async function calendarStatus(userId: string) {
  const access = await hasCalendarAccess(userId);
  const [link] = await db().select().from(googleLink).where(eq(googleLink.userId, userId));
  const a = await googleAccount(userId);
  return {
    connected: access,
    hasGoogle: Boolean(a),
    status: link?.status ?? (access ? "new" : "off"),
    lastSyncAt: link?.lastSyncAt ?? null,
    lastError: link?.lastError ?? "",
    calendarId: link?.calendarId ?? "",
  };
}

export async function disconnectCalendar(userId: string, removeCalendar: boolean) {
  const [link] = await db().select().from(googleLink).where(eq(googleLink.userId, userId));
  if (removeCalendar && link?.calendarId) {
    try {
      const token = await accessToken(userId);
      await call(token, "DELETE", `/calendars/${encodeURIComponent(link.calendarId)}`);
    } catch {
      /* already gone */
    }
  }
  await db().delete(googleLink).where(eq(googleLink.userId, userId));
  await db().update(practice).set({ gcalEventId: null }).where(eq(practice.userId, userId));
  await db().update(account).set({ scope: "openid email profile" }).where(and(eq(account.userId, userId), eq(account.providerId, "google")));
}

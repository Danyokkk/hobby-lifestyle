/**
 * Moves accounts from Hobby Lifestyle 1.0 (table public.users, progress kept as a JSON blob)
 * into the 2.0 schema `hl`. Safe to run again: users already imported are skipped.
 *
 *   pnpm --filter @hobby/db import-legacy            # import
 *   pnpm --filter @hobby/db import-legacy --dry-run  # only report what would happen
 *
 * What moves: name, email, password (the 1.0 scrypt hash keeps working), Google sign-in,
 * the goal with its milestones and every session (done, skipped, planned), skills, points,
 * free time, time zone, and the Google Calendar connection (the refresh token is decrypted with
 * APP_SECRET exactly like 1.0 did, and existing events are reused, not duplicated).
 * Demo accounts are not moved. Nothing in public.* is changed.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { HOBBIES, XP } from "@hobby/config";
import * as schema from "./schema";
import { fernetDecrypt } from "./fernet";
import { newId } from "./index";

const here = path.dirname(fileURLToPath(import.meta.url));
for (const file of [path.join(here, "../../../.env"), path.join(here, "../.env")]) {
  try {
    process.loadEnvFile(file);
  } catch {
    /* no .env file there */
  }
}
const dry = process.argv.includes("--dry-run");
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const CALENDAR_SCOPES = "https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/calendar.freebusy";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const AVATAR: Record<string, string> = { ember: "#EE6A35", ocean: "#2563EB", forest: "#16A34A", grape: "#7C3AED", rose: "#E11D48", sand: "#CA8A04" };

type Legacy = {
  id: string;
  email: string | null;
  name: string;
  password: string;
  google_sub: string | null;
  created: number;
  data: string;
  g_email: string | null;
  g_token: string | null;
  g_calendar: string | null;
  g_pushed: string | null;
};
type Obj = Record<string, unknown>;
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const arr = (v: unknown) => (Array.isArray(v) ? (v as Obj[]) : []);
const isoDate = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) ? str(v) : "");

async function main() {
  const sql = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const db = drizzle(sql, { schema });
  const secret = process.env.APP_SECRET ?? "";
  try {
    const legacy = await sql<Legacy[]>`
      select u.id, u.email, u.name, u.password, u.google_sub, u.created, u.data,
             g.email as g_email, g.refresh_token as g_token, g.calendar_id as g_calendar, g.pushed as g_pushed
      from public.users u left join public.google g on g.user_id = u.id
      where u.is_demo = 0
      order by u.created`;
    console.log(`Hobby Lifestyle 1.0: ${legacy.length} accounts (demos excluded)${dry ? " · dry run" : ""}`);
    let moved = 0;
    for (const u of legacy) {
      const label = `account ${u.id}`;
      const already = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.legacyId, u.id));
      if (already.length) {
        console.log(`· ${label}: already imported`);
        continue;
      }
      const email = (u.email || u.g_email || `${u.id}@users.hobby.daan1k.xyz`).toLowerCase();
      const taken = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
      if (taken.length) {
        console.log(`! ${label}: its email already has a 2.0 account, skipped`);
        continue;
      }
      let data: Obj = {};
      try {
        data = JSON.parse(u.data || "{}") as Obj;
      } catch {
        /* keep empty */
      }
      const prof = (data.profile ?? {}) as Obj;
      const g = (data.goal ?? {}) as Obj;
      const sessions = arr(data.sessions);
      const milestones = arr(data.milestones);
      const resources = arr(data.resources);
      let pushed: Record<string, { event?: string }> = {};
      try {
        pushed = JSON.parse(u.g_pushed || "{}");
      } catch {
        /* none */
      }
      const refresh = u.g_token ? fernetDecrypt(u.g_token, secret) : "";
      const userId = u.id;
      const goalId = newId("goal");
      const hobbyName = str(g.hobby, "My hobby");
      const style = HOBBIES.find((h) => h.name.toLowerCase() === hobbyName.toLowerCase());
      const done = sessions.filter((s) => s.status === "done");
      const xp = Math.max(0, Math.round(num(data.earlier_points))) + done.reduce((t, s) => t + XP.session + num(s.minutes, 30) * XP.perMinute, 0);
      const startDate = isoDate(g.start_date) || isoDate(sessions[0]?.date) || new Date().toISOString().slice(0, 10);
      const deadline = isoDate(g.deadline) || isoDate(sessions.at(-1)?.date) || startDate;

      const summary = `${label}: ${u.password ? "password" : ""}${u.password && u.google_sub ? " + " : ""}${u.google_sub ? "Google" : ""}, goal "${hobbyName}", ${sessions.length} sessions (${done.length} done), ${xp} XP${u.g_calendar ? `, calendar ${refresh ? "connected" : "needs reconnect"}` : ""}`;
      if (dry) {
        console.log(`→ ${summary}`);
        moved++;
        continue;
      }

      await db.transaction(async (tx) => {
        await tx.insert(schema.user).values({
          id: userId,
          name: u.name || "Friend",
          email,
          emailVerified: Boolean(u.google_sub),
          image: str(prof.avatar_url) || null,
          legacyId: u.id,
          createdAt: new Date(u.created * 1000),
        });
        if (u.password) {
          await tx.insert(schema.account).values({ id: newId("acc"), accountId: userId, providerId: "credential", userId, password: u.password });
        }
        if (u.google_sub) {
          await tx.insert(schema.account).values({
            id: newId("acc"),
            accountId: u.google_sub,
            providerId: "google",
            userId,
            refreshToken: refresh || null,
            scope: refresh ? `openid email profile ${CALENDAR_SCOPES}` : "openid email profile",
          });
        }
        await tx.insert(schema.profile).values({
          userId,
          timezone: str(data.tz) || "UTC",
          sessionMinutes: num(prof.session_minutes, 30),
          freeSlots: arr(prof.free_slots)
            .map((s) => ({ day: DAYS.indexOf(str(s.day)), start: str(s.start), end: str(s.end) }))
            .filter((s) => s.day >= 0 && s.start && s.end),
          xp,
          city: str(prof.city),
          avatarColor: AVATAR[str(prof.avatar_color)] ?? "#EE6A35",
          showOnLeaderboard: prof.show_on_leaderboard !== false,
          onboarded: true,
        });
        if (g.hobby) {
          await tx.insert(schema.goal).values({
            id: goalId,
            userId,
            hobby: hobbyName,
            emoji: style?.icon ?? "sparkle",
            color: style?.color ?? "#EE6A35",
            target: str(g.target, `Learn ${hobbyName}`),
            level: str(g.level, "Beginner"),
            startDate,
            deadline,
            weeks: Math.max(1, num(data.plan_weeks, milestones.length || 1)),
            source: "imported",
          });
          if (milestones.length) {
            await tx.insert(schema.milestone).values(
              milestones.map((m) => ({ id: newId("ms"), goalId, week: num(m.week, 1), title: str(m.title, "Milestone"), detail: str(m.detail) })),
            );
          }
          const rows = sessions
            .filter((s) => isoDate(s.date) && /^\d{2}:\d{2}$/.test(str(s.start)))
            .map((s) => {
              const res = resources.find((r) => str(r.title) === str(s.resource));
              const status = ["done", "skipped"].includes(str(s.status)) ? str(s.status) : "planned";
              return {
                id: `ps_${userId}_${str(s.id, newId())}`,
                userId,
                goalId,
                week: num(s.week, 1),
                date: str(s.date),
                start: str(s.start),
                minutes: num(s.minutes, 30),
                title: str(s.title, "Practice"),
                detail: str(s.detail),
                resources: s.resource ? [{ title: str(s.resource), url: str(res?.url), kind: str(res?.kind), source: str(res?.source) }] : [],
                status,
                doneAt: status === "done" ? new Date(`${str(s.date)}T${str(s.start)}:00Z`) : null,
                gcalEventId: pushed[str(s.id)]?.event ?? null,
              };
            });
          for (let i = 0; i < rows.length; i += 200) await tx.insert(schema.practice).values(rows.slice(i, i + 200));
          const skills = Array.isArray(prof.skills) ? (prof.skills as unknown[]).map((x) => str(x)).filter(Boolean) : [];
          if (skills.length) {
            await tx.insert(schema.skill).values(skills.map((title, i) => ({ id: newId("sk"), userId, goalId, title, stage: "mastered", position: i })));
          }
        }
        if (xp > 0) await tx.insert(schema.xpEvent).values({ id: newId("xp"), userId, kind: "import", points: xp, label: "Progress from Hobby Lifestyle 1.0" });
        if (u.google_sub && u.g_calendar) {
          await tx.insert(schema.googleLink).values({
            userId,
            email: u.g_email ?? "",
            calendarId: u.g_calendar,
            syncToken: "",
            status: refresh ? "ok" : "reconnect",
            lastError: refresh ? "" : "Please connect Google Calendar again.",
          });
        }
      });
      console.log(`Done: ${summary}`);
      moved++;
    }
    console.log(`${dry ? "Would import" : "Imported"} ${moved} account(s).`);
  } finally {
    await sql.end();
  }
}

await main();

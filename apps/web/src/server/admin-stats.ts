import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@hobby/db";

/**
 * The admin panel's numbers: the whole app (users, activity, sign-ins, pages, actions, retention, plans,
 * habits, the coach, notifications), the activity feed, and "what to improve", worked out from the logs.
 * Real accounts only unless a figure says otherwise (demo accounts are counted on their own).
 */

async function rows<T>(q: SQL): Promise<T[]> {
  return (await db().execute(q)) as unknown as T[];
}
async function one<T>(q: SQL): Promise<T> {
  return ((await rows<T>(q))[0] ?? {}) as T;
}
const n = (v: unknown) => Number(v ?? 0) || 0;

export type Series = { day: string; value: number }[];

/** 30 days, oldest first, with empty days filled in. */
function fill(points: { day: string; value: unknown }[], days = 30): Series {
  const by = new Map(points.map((p) => [String(p.day), n(p.value)]));
  const out: Series = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ day, value: by.get(day) ?? 0 });
  }
  return out;
}

export async function appStatistics() {
  const [users, active, signups, activeDaily, signInDaily, methods, devices, pages, actions, retention, plans, habits, coach, models, notices, firstLog] = await Promise.all([
    one<Record<string, unknown>>(sql`
      select count(*) filter (where not is_demo) as real,
             count(*) filter (where is_demo) as demo,
             count(*) filter (where not is_demo and created_at > now() - interval '7 days') as new7,
             count(*) filter (where not is_demo and created_at > now() - interval '30 days') as new30,
             count(*) filter (where not is_demo and email_verified) as verified
      from hl."user"`),
    one<Record<string, unknown>>(sql`
      select count(distinct a.user_id) filter (where not u.is_demo and a.at > now() - interval '1 day') as dau,
             count(distinct a.user_id) filter (where not u.is_demo and a.at > now() - interval '7 days') as wau,
             count(distinct a.user_id) filter (where not u.is_demo) as mau,
             count(distinct a.user_id) filter (where u.is_demo and a.at > now() - interval '7 days') as demo_wau
      from hl.activity a join hl."user" u on u.id = a.user_id
      where a.at > now() - interval '30 days'`),
    rows<{ day: string; value: number }>(sql`
      select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*) as value
      from hl."user" where not is_demo and created_at > now() - interval '30 days' group by 1`),
    rows<{ day: string; value: number }>(sql`
      select to_char(date_trunc('day', a.at), 'YYYY-MM-DD') as day, count(distinct a.user_id) as value
      from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.at > now() - interval '30 days' group by 1`),
    rows<{ day: string; value: number }>(sql`
      select to_char(date_trunc('day', a.at), 'YYYY-MM-DD') as day, count(*) as value
      from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.kind = 'sign_in' and a.at > now() - interval '30 days' group by 1`),
    rows<{ method: string; n: number }>(sql`
      select a.name as method, count(*) as n from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.kind in ('sign_in', 'sign_up') and a.at > now() - interval '30 days'
      group by 1 order by 2 desc`),
    rows<{ device: string; n: number }>(sql`
      select coalesce(a.device, 'Unknown') as device, count(distinct a.user_id) as n from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.kind in ('sign_in', 'sign_up', 'page') and a.at > now() - interval '30 days'
      group by 1 order by 2 desc limit 8`),
    rows<{ page: string; views: number; people: number; secs: number }>(sql`
      select a.name as page,
             count(*) filter (where coalesce((a.props->>'cont')::boolean, false) = false) as views,
             count(distinct a.user_id) as people,
             coalesce(round(avg(nullif((a.props->>'ms')::numeric, 0)) / 1000), 0) as secs
      from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.kind = 'page' and a.at > now() - interval '30 days'
      group by 1 order by 2 desc limit 15`),
    rows<{ action: string; n: number; people: number }>(sql`
      select a.name as action, count(*) as n, count(distinct a.user_id) as people
      from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.kind = 'action' and a.at > now() - interval '30 days'
      group by 1 order by 2 desc limit 20`),
    one<Record<string, unknown>>(sql`
      with c as (select id, created_at from hl."user" where not is_demo and created_at < now() - interval '8 days' and created_at > now() - interval '90 days')
      select count(*) as cohort,
             count(*) filter (where exists (select 1 from hl.activity a where a.user_id = c.id and a.at >= c.created_at + interval '1 day' and a.at < c.created_at + interval '2 days')) as d1,
             count(*) filter (where exists (select 1 from hl.activity a where a.user_id = c.id and a.at >= c.created_at + interval '1 day' and a.at < c.created_at + interval '8 days')) as d7
      from c`),
    one<Record<string, unknown>>(sql`
      select (select count(*) from hl.goal g join hl."user" u on u.id = g.user_id where not u.is_demo) as goals,
             (select count(*) from hl.goal g join hl."user" u on u.id = g.user_id where not u.is_demo and g.status = 'active') as active_goals,
             count(*) filter (where p.status = 'done') as done,
             count(*) filter (where p.status = 'skipped') as skipped,
             count(*) filter (where p.status = 'planned' and p.date >= current_date) as upcoming,
             count(*) filter (where p.date > current_date - 30 and p.date <= current_date and p.status = 'done') as done30,
             count(*) filter (where p.date > current_date - 30 and p.date <= current_date) as due30,
             coalesce(sum(p.focus_seconds) / 60, 0) as focus_minutes
      from hl.practice p join hl."user" u on u.id = p.user_id where not u.is_demo`),
    one<Record<string, unknown>>(sql`
      select (select count(*) from hl.habit h join hl."user" u on u.id = h.user_id where not u.is_demo) as habits,
             (select count(*) from hl.habit_log l join hl.habit h on h.id = l.habit_id join hl."user" u on u.id = h.user_id
               where not u.is_demo and l.date > current_date - 30) as ticks30,
             (select coalesce(sum(xp), 0) from hl.profile p join hl."user" u on u.id = p.user_id where not u.is_demo) as xp`),
    one<Record<string, unknown>>(sql`
      select count(*) filter (where m.role = 'user') as messages,
             count(*) filter (where m.role = 'user' and m.created_at > now() - interval '30 days') as messages30,
             count(distinct m.user_id) filter (where m.created_at > now() - interval '30 days') as people30,
             count(*) filter (where m.role = 'user' and m.voice and m.created_at > now() - interval '30 days') as voice30,
             coalesce(round(avg(m.latency_ms) filter (where m.role = 'assistant' and m.created_at > now() - interval '30 days')), 0) as latency,
             count(*) filter (where m.rating = 1) as up,
             count(*) filter (where m.rating = -1) as down,
             count(*) filter (where m.model = 'guard' and m.created_at > now() - interval '30 days') as guard30,
             count(*) filter (where m.model = 'rules' and m.role = 'assistant' and m.created_at > now() - interval '30 days') as offline30,
             count(*) filter (where m.role = 'assistant' and m.created_at > now() - interval '30 days') as answers30
      from hl.assistant_message m join hl."user" u on u.id = m.user_id where not u.is_demo`),
    rows<{ model: string; n: number }>(sql`
      select coalesce(nullif(m.model, ''), 'unknown') as model, count(*) as n
      from hl.assistant_message m join hl."user" u on u.id = m.user_id
      where not u.is_demo and m.role = 'assistant' and m.created_at > now() - interval '30 days'
      group by 1 order by 2 desc limit 8`),
    one<Record<string, unknown>>(sql`
      select count(*) filter (where created_at > now() - interval '30 days') as sent30,
             count(*) filter (where created_at > now() - interval '30 days' and read_at is not null) as read30,
             count(*) filter (where kind = 'security' and created_at > now() - interval '30 days') as security30,
             (select count(distinct user_id) from hl.push_subscription) as push_people
      from hl.notification`),
    one<Record<string, unknown>>(sql`select min(at) as first from hl.activity`),
  ]);
  return {
    since: firstLog.first ? new Date(String(firstLog.first)).toISOString() : null,
    users: { real: n(users.real), demo: n(users.demo), new7: n(users.new7), new30: n(users.new30), verified: n(users.verified) },
    active: { dau: n(active.dau), wau: n(active.wau), mau: n(active.mau), demoWau: n(active.demo_wau) },
    signupsDaily: fill(signups),
    activeDaily: fill(activeDaily),
    signInsDaily: fill(signInDaily),
    methods: methods.map((m) => ({ label: m.method, value: n(m.n) })),
    devices: devices.map((d) => ({ label: d.device, value: n(d.n) })),
    pages: pages.map((p) => ({ page: p.page, views: n(p.views), people: n(p.people), secs: n(p.secs) })),
    actions: actions.map((a) => ({ action: a.action, n: n(a.n), people: n(a.people) })),
    retention: { cohort: n(retention.cohort), d1: n(retention.d1), d7: n(retention.d7) },
    plans: {
      goals: n(plans.goals),
      activeGoals: n(plans.active_goals),
      done: n(plans.done),
      skipped: n(plans.skipped),
      upcoming: n(plans.upcoming),
      done30: n(plans.done30),
      due30: n(plans.due30),
      focusMinutes: n(plans.focus_minutes),
    },
    habits: { habits: n(habits.habits), ticks30: n(habits.ticks30), xp: n(habits.xp) },
    coach: {
      messages: n(coach.messages),
      messages30: n(coach.messages30),
      people30: n(coach.people30),
      voice30: n(coach.voice30),
      latency: n(coach.latency),
      up: n(coach.up),
      down: n(coach.down),
      guard30: n(coach.guard30),
      offline30: n(coach.offline30),
      answers30: n(coach.answers30),
    },
    models: models.map((m) => ({ label: m.model, value: n(m.n) })),
    notices: { sent30: n(notices.sent30), read30: n(notices.read30), security30: n(notices.security30), pushPeople: n(notices.push_people) },
  };
}
export type AppStatistics = Awaited<ReturnType<typeof appStatistics>>;

export type FeedRow = { id: string; kind: string; name: string; props: Record<string, unknown>; device: string | null; ip: string | null; at: string; userId: string; userName: string; isDemo: boolean };

/** The activity feed, newest first: by kind, by person (name or address), real accounts or all. */
export async function activityFeed(f: { kind?: string; user?: string; demos?: boolean; before?: string; limit?: number } = {}): Promise<FeedRow[]> {
  const limit = Math.min(200, Math.max(10, f.limit ?? 80));
  const who = f.user?.trim() ? `%${f.user.trim().toLowerCase()}%` : null;
  const list = await rows<Record<string, unknown>>(sql`
    select a.id, a.kind, a.name, a.props, a.device, a.ip, a.at, a.user_id, u.name as user_name, u.is_demo
    from hl.activity a join hl."user" u on u.id = a.user_id
    where true
      ${f.kind ? sql`and a.kind = ${f.kind}` : sql``}
      ${f.demos ? sql`` : sql`and not u.is_demo`}
      ${who ? sql`and (lower(u.name) like ${who} or lower(u.email) like ${who} or u.id = ${f.user!.trim()})` : sql``}
      ${f.before ? sql`and a.at < ${new Date(f.before)}` : sql``}
    order by a.at desc limit ${limit}`);
  return list.map((r) => ({
    id: String(r.id),
    kind: String(r.kind),
    name: String(r.name),
    props: (r.props ?? {}) as Record<string, unknown>,
    device: (r.device as string | null) ?? null,
    ip: (r.ip as string | null) ?? null,
    at: new Date(String(r.at)).toISOString(),
    userId: String(r.user_id),
    userName: String(r.user_name ?? ""),
    isDemo: Boolean(r.is_demo),
  }));
}

export type Insight = {
  id: string;
  level: "high" | "medium" | "low";
  area: "coach" | "pages" | "activation" | "plans" | "voice";
  title: string;
  detail: string;
  /** A line the coach can be taught (added to its instructions with one click), when the fix is the coach's. */
  teach?: string;
};

/**
 * What to improve, worked out from the last 30 days of logs: where people leave quickly, features nobody
 * finds, how many sign-ups get as far as a plan, skipped sessions, and how the coach is doing (fallbacks,
 * thumbs down, interrupted voice replies). Coach findings come with a line to teach the coach.
 */
export async function insights(s?: AppStatistics): Promise<Insight[]> {
  const st = s ?? (await appStatistics());
  const out: Insight[] = [];
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  const [activation, voice] = await Promise.all([
    one<Record<string, unknown>>(sql`
      select count(*) as signups,
             count(*) filter (where exists (select 1 from hl.goal g where g.user_id = u.id)) as with_goal,
             count(*) filter (where exists (select 1 from hl.practice p where p.user_id = u.id and p.status = 'done')) as practised
      from hl."user" u where not u.is_demo and u.created_at > now() - interval '30 days'`),
    one<Record<string, unknown>>(sql`
      select count(*) filter (where a.name = 'coach_message' and a.props->>'mode' = 'voice') as voice,
             count(*) filter (where a.name = 'coach_message' and (a.props->>'interrupted')::boolean) as interrupted
      from hl.activity a join hl."user" u on u.id = a.user_id
      where not u.is_demo and a.kind = 'action' and a.at > now() - interval '30 days'`),
  ]);

  // Sign-ups that never get to a plan, or never practise.
  const signups = n(activation.signups);
  if (signups >= 5) {
    const goal = pct(n(activation.with_goal), signups);
    const practised = pct(n(activation.practised), signups);
    if (goal < 70)
      out.push({ id: "activation-goal", level: goal < 40 ? "high" : "medium", area: "activation", title: `Only ${goal}% of new accounts create a goal`, detail: `${n(activation.with_goal)} of ${signups} sign-ups in the last 30 days made a plan. Look at the first screens after sign-up and the goal wizard.` });
    if (practised < 50)
      out.push({ id: "activation-practice", level: practised < 25 ? "high" : "medium", area: "activation", title: `${practised}% of new accounts finish a first session`, detail: `${n(activation.practised)} of ${signups} sign-ups practised at least once. A shorter first session or a reminder could help.` });
  }

  // Pages people leave within seconds.
  for (const p of st.pages) {
    if (p.views >= 10 && p.secs > 0 && p.secs < 6 && !["/today", "/"].includes(p.page))
      out.push({ id: `quick-${p.page}`, level: "medium", area: "pages", title: `People leave ${p.page} after ${p.secs}s on average`, detail: `${p.views} visits by ${p.people} people. Either they find what they need at once, or the page does not answer why they came.` });
  }

  // Features few active people ever open.
  if (st.active.mau >= 10) {
    for (const [page, name] of [
      ["/habits", "Habits"],
      ["/stats", "Stats"],
      ["/calendar", "Calendar"],
      ["/community", "Community"],
      ["/connections", "Connections"],
    ] as const) {
      const people = st.pages.find((p) => p.page === page)?.people ?? 0;
      const share = pct(people, st.active.mau);
      if (share < 15) out.push({ id: `unused-${page}`, level: "low", area: "pages", title: `${name} is opened by ${share}% of active people`, detail: `${people} of ${st.active.mau} people active in the last 30 days opened it. Make it easier to find, or ask the coach to suggest it.`, teach: `When it fits, suggest the ${name} page (${page}) and say in one line what it is good for.` });
    }
  }

  // Skipped sessions.
  const closed = st.plans.done + st.plans.skipped;
  if (closed >= 20 && pct(st.plans.skipped, closed) > 30)
    out.push({ id: "skips", level: "medium", area: "plans", title: `${pct(st.plans.skipped, closed)}% of finished sessions were skipped`, detail: "Plans may be too ambitious. Shorter sessions or fewer per week could keep people going.", teach: "If they skip often, offer a shorter session (10-15 minutes) instead of the planned one." });

  // The coach.
  const c = st.coach;
  if (c.answers30 >= 20 && pct(c.offline30, c.answers30) > 20)
    out.push({ id: "coach-offline", level: "high", area: "coach", title: `The AI was unavailable for ${pct(c.offline30, c.answers30)}% of coach answers`, detail: `${c.offline30} of ${c.answers30} answers came from the offline coach. Add a provider key or raise limits (see BLOCKERS.md).` });
  const rated = c.up + c.down;
  if (rated >= 10 && pct(c.down, rated) > 25)
    out.push({ id: "coach-down", level: "medium", area: "coach", title: `${pct(c.down, rated)}% of rated coach answers got a thumbs down`, detail: "Read the thumbs-down chats in Live conversations and teach the coach what went wrong.", teach: "Answer the exact question first, in one or two sentences; only then offer one next step." });
  if (c.latency > 6000) out.push({ id: "coach-slow", level: "medium", area: "coach", title: `Coach answers take ${(c.latency / 1000).toFixed(1)}s on average`, detail: "Lower the effort in AI settings, or use a faster model." });
  const v = n(voice.voice);
  if (v >= 10 && pct(n(voice.interrupted), v) > 30)
    out.push({ id: "voice-cut", level: "medium", area: "voice", title: `${pct(n(voice.interrupted), v)}% of spoken replies get interrupted`, detail: "People talk over the coach a lot: spoken answers are probably too long.", teach: "When speaking by voice, answer in one short sentence, then stop and let them talk." });
  if (c.guard30 >= 5) out.push({ id: "coach-guard", level: "low", area: "coach", title: `${c.guard30} requests were refused as illegal or harmful`, detail: "The guard answered these before any model. Check Live conversations if they look like false alarms." });

  // Retention, once there is enough history.
  if (st.retention.cohort >= 10 && pct(st.retention.d7, st.retention.cohort) < 30)
    out.push({ id: "retention", level: "high", area: "activation", title: `${pct(st.retention.d7, st.retention.cohort)}% come back within a week of signing up`, detail: `Of ${st.retention.cohort} people who signed up 8 to 90 days ago. Reminders and a clear next session after sign-up help most.` });

  const rank = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

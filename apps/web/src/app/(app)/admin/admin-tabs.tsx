"use client";
import * as React from "react";
import { toast } from "sonner";
import { GraduationCap, LogIn, LogOut, Megaphone, MousePointerClick, RefreshCw, Send, UserPlus, Eye } from "lucide-react";
import type { AppStatistics, FeedRow, Insight, Series } from "@/server/admin-stats";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label, Segmented, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { activityFeedAction, broadcastAction, teachCoachAction } from "./actions";
import { useSave } from "@/lib/use-save";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

/* ------------------------------------------------------------------ Activity */

const KINDS = [
  { value: "", label: "Everything" },
  { value: "sign_in", label: "Sign-ins" },
  { value: "sign_up", label: "Sign-ups" },
  { value: "page", label: "Pages" },
  { value: "action", label: "Actions" },
  { value: "sign_out", label: "Sign-outs" },
];

function KindIcon({ kind }: { kind: string }) {
  const c = "size-4";
  if (kind === "sign_in") return <LogIn className={c} />;
  if (kind === "sign_up") return <UserPlus className={c} />;
  if (kind === "sign_out") return <LogOut className={c} />;
  if (kind === "page") return <Eye className={c} />;
  return <MousePointerClick className={c} />;
}

function describe(r: FeedRow): string {
  if (r.kind === "sign_in") return `signed in with ${r.name}`;
  if (r.kind === "sign_up") return `created an account (${r.name})`;
  if (r.kind === "sign_out") return "signed out";
  if (r.kind === "page") {
    const secs = Number(r.props.ms ?? 0) / 1000;
    return `${r.props.cont ? "came back to" : "opened"} ${r.name}${secs ? ` · ${secs < 60 ? `${Math.round(secs)} s` : `${Math.round(secs / 60)} min`}` : ""}`;
  }
  const extra = Object.entries(r.props)
    .map(([k, v]) => (v === true ? k : `${k} ${String(v)}`))
    .join(", ");
  return `${r.name.replace(/_/g, " ")}${extra ? ` (${extra})` : ""}`;
}

/** Everything people do, newest first, live: sign-ins with device and method, pages, actions. */
export function ActivityTab({ initial }: { initial: FeedRow[] }) {
  const [rows, setRows] = React.useState(initial);
  const [kind, setKind] = React.useState("");
  const [who, setWho] = React.useState("");
  const [demos, setDemos] = React.useState(false);
  const [live, setLive] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const filters = React.useRef({ kind, who, demos });
  React.useEffect(() => {
    filters.current = { kind, who, demos };
  });

  const load = React.useCallback(async (before?: string) => {
    setBusy(true);
    try {
      const f = filters.current;
      const got = await activityFeedAction({ kind: f.kind || undefined, user: f.who, demos: f.demos, before });
      setRows((r) => (before ? [...r, ...got.filter((g) => !r.some((x) => x.id === g.id))] : got));
    } catch {
      toast.error("Could not load the activity.");
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    const id = setTimeout(() => void load(), 250);
    return () => clearTimeout(id);
  }, [kind, who, demos, load]);
  React.useEffect(() => {
    if (!live) return;
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 10_000);
    return () => clearInterval(id);
  }, [live, load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Label htmlFor="feed-who">Person</Label>
          <Input id="feed-who" placeholder="Name, email or user id" value={who} onChange={(e) => setWho(e.target.value)} />
        </div>
        <Segmented value={kind} onChange={setKind} layoutId="feed-kind" options={KINDS} />
        <label className="flex h-10 items-center gap-2 text-[13px] text-body">
          <input type="checkbox" checked={demos} onChange={(e) => setDemos(e.target.checked)} className="size-4 accent-[var(--color-accent)]" /> Include demos
        </label>
        <Button variant={live ? "soft" : "outline"} size="sm" onClick={() => setLive((v) => !v)}>
          <RefreshCw className={cn(live && busy && "animate-spin")} /> {live ? "Live" : "Paused"}
        </Button>
      </div>
      <p className="text-[12px] text-muted">Kept 90 days. Addresses are shortened (last part hidden); pages are paths only, never what people type.</p>
      <div className="card overflow-hidden p-0">
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-[14px] text-muted">Nothing logged yet for these filters.</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[14px]">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", r.kind === "sign_in" || r.kind === "sign_up" ? "bg-accent-wash text-accent-deep" : "bg-wash text-ink")}>
                  <KindIcon kind={r.kind} />
                </span>
                <button className="font-medium text-ink hover:underline" onClick={() => setWho(r.userId)} title="Show only this person">
                  {r.userName || "Someone"}
                </button>
                {r.isDemo && <Badge>demo</Badge>}
                <span className="min-w-0 flex-1 text-body">{describe(r)}</span>
                <span className="text-[12px] text-muted">
                  {[r.device, r.ip].filter(Boolean).join(" · ")}
                  {r.device || r.ip ? " · " : ""}
                  <time dateTime={r.at}>{when(r.at)}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {rows.length >= 80 && (
        <div className="flex justify-center">
          <Button variant="outline" loading={busy} onClick={() => void load(rows[rows.length - 1]?.at)}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Statistics */

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="text-[12px] text-faint">{label}</div>
      <div className="mt-1 text-[26px] font-bold tracking-[-0.03em] text-ink">{value}</div>
      {sub && <div className="text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

/**
 * One measure over 30 days: thin bars of one colour with a 2px gap, rounded ends on the baseline. Hover
 * (or focus) a day for its value; the same numbers are in a table below for reading without a mouse.
 */
function DayBars({ title, series, unit }: { title: string; series: Series; unit: string }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const max = Math.max(1, ...series.map((p) => p.value));
  const total = series.reduce((a, p) => a + p.value, 0);
  const id = React.useId();
  const h = hover === null ? null : series[hover];
  return (
    <section className="card p-5" aria-labelledby={`${id}-t`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${id}-t`} className="text-[15px] font-semibold text-ink">
          {title}
        </h3>
        <span className="text-[13px] text-muted">
          {h ? `${dayLabel(h.day)}: ${h.value} ${unit}` : `${total} ${unit} in 30 days`}
        </span>
      </div>
      <div className="mt-4 flex h-32 items-end gap-[2px] border-b border-line" onMouseLeave={() => setHover(null)} role="img" aria-label={`${title}: ${total} ${unit} in 30 days, highest ${max} in a day`}>
        {series.map((p, i) => (
          <button
            key={p.day}
            type="button"
            tabIndex={-1}
            aria-hidden
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            className="group flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className={cn("block w-full rounded-t-[4px] transition-colors", p.value ? (hover === i ? "bg-accent-deep" : "bg-accent") : "bg-transparent")}
              style={{ height: p.value ? `${Math.max(3, (p.value / max) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted">
        <span>{dayLabel(series[0]?.day ?? "")}</span>
        <span>{dayLabel(series[series.length - 1]?.day ?? "")}</span>
      </div>
      <details className="mt-2 text-[12px] text-muted">
        <summary className="cursor-pointer select-none">Table</summary>
        <table className="mt-2 w-full">
          <tbody>
            {series
              .filter((p) => p.value)
              .map((p) => (
                <tr key={p.day} className="border-t border-line">
                  <td className="py-1">{dayLabel(p.day)}</td>
                  <td className="py-1 text-right tabular-nums text-ink">{p.value}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/** A breakdown: one bar per row, label and number in text, so colour never carries meaning. */
function Breakdown({ title, rows, empty = "No data yet." }: { title: string; rows: { label: string; value: number }[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <section className="card p-5">
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} title={`${r.label}: ${r.value} (${pct(r.value, total)})`}>
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-body">{r.label}</span>
                <span className="shrink-0 tabular-nums text-ink">
                  {r.value} <span className="text-muted">· {pct(r.value, total)}</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-wash">
                <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Table({ title, head, rows }: { title: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <section className="card overflow-hidden p-0">
      <h3 className="px-5 pb-2 pt-4 text-[15px] font-semibold text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-[13px] text-muted">No data yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-line bg-surface-2 text-left text-[12px] text-muted">
                {head.map((h, i) => (
                  <th key={h} className={cn("px-5 py-2 font-medium", i > 0 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r[0])} className="border-b border-line last:border-b-0">
                  {r.map((c, i) => (
                    <td key={i} className={cn("px-5 py-2", i === 0 ? "font-mono text-[12px] text-ink" : "text-right tabular-nums text-body")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** The whole app in numbers: people, activity, sign-ins, pages, actions, plans, habits, the coach, notifications. */
export function StatsTab({ stats: s }: { stats: AppStatistics }) {
  const closed = s.plans.done + s.plans.skipped;
  return (
    <div className="space-y-6">
      <p className="text-[13px] text-muted">
        Real accounts unless noted; demo accounts are counted apart. Activity figures start {s.since ? `on ${new Date(s.since).toLocaleDateString()}` : "with the first logged visit"}, when the activity log was switched on.
      </p>

      <h2 className="text-[17px] font-semibold text-ink">People</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Accounts" value={s.users.real} sub={`+${s.users.new7} this week · +${s.users.new30} in 30 days · ${s.users.demo} demos`} />
        <Tile label="Active today" value={s.active.dau} sub={`${s.active.wau} this week · ${s.active.mau} in 30 days · ${s.active.demoWau} demos this week`} />
        <Tile label="Stickiness" value={pct(s.active.dau, s.active.mau)} sub="active today ÷ active in 30 days" />
        <Tile label="Come back within a week" value={pct(s.retention.d7, s.retention.cohort)} sub={s.retention.cohort ? `${pct(s.retention.d1, s.retention.cohort)} the next day · of ${s.retention.cohort} sign-ups 8–90 days ago` : "needs sign-ups older than 8 days"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <DayBars title="Active people per day" series={s.activeDaily} unit="people-days" />
        <DayBars title="Sign-ups per day" series={s.signupsDaily} unit="sign-ups" />
        <DayBars title="Sign-ins per day" series={s.signInsDaily} unit="sign-ins" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Breakdown title="How people sign in (30 days)" rows={s.methods} />
        <Breakdown title="Devices (people, 30 days)" rows={s.devices} />
      </div>

      <h2 className="text-[17px] font-semibold text-ink">Pages and actions (30 days)</h2>
      <div className="grid gap-4 xl:grid-cols-2">
        <Table title="Pages" head={["Page", "Visits", "People", "Avg. time"]} rows={s.pages.map((p) => [p.page, p.views, p.people, p.secs ? `${p.secs} s` : "–"])} />
        <Table title="Actions" head={["Action", "Times", "People"]} rows={s.actions.map((a) => [a.action.replace(/_/g, " "), a.n, a.people])} />
      </div>

      <h2 className="text-[17px] font-semibold text-ink">Plans and habits</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Goals" value={s.plans.goals} sub={`${s.plans.activeGoals} active`} />
        <Tile label="Sessions practised" value={s.plans.done} sub={`${pct(s.plans.done, closed)} of finished ones · ${s.plans.skipped} skipped · ${s.plans.upcoming} coming up`} />
        <Tile label="Due sessions done, 30 days" value={pct(s.plans.done30, s.plans.due30)} sub={`${s.plans.done30} of ${s.plans.due30}`} />
        <Tile label="Focus time" value={`${Math.round(s.plans.focusMinutes / 60)} h`} sub={`${s.habits.habits} habits · ${s.habits.ticks30} ticks in 30 days · ${s.habits.xp} XP earned`} />
      </div>

      <h2 className="text-[17px] font-semibold text-ink">Coach</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Questions, 30 days" value={s.coach.messages30} sub={`${s.coach.people30} people · ${pct(s.coach.voice30, s.coach.messages30)} by voice · ${s.coach.messages} all time`} />
        <Tile label="Avg. answer time" value={`${(s.coach.latency / 1000).toFixed(1)} s`} sub="30 days" />
        <Tile label="Thumbs up" value={pct(s.coach.up, s.coach.up + s.coach.down)} sub={`${s.coach.up} up · ${s.coach.down} down`} />
        <Tile label="Without the AI" value={pct(s.coach.offline30, s.coach.answers30)} sub={`${s.coach.offline30} offline answers · ${s.coach.guard30} refused by the guard`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Breakdown title="Who answered (30 days)" rows={s.models} />
        <section className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">Notifications (30 days)</h3>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-[13px]">
            {[
              ["Sent", s.notices.sent30],
              ["Read", pct(s.notices.read30, s.notices.sent30)],
              ["New-device sign-ins", s.notices.security30],
              ["People with push on", s.notices.pushPeople],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <dt className="text-muted">{k}</dt>
                <dd className="mt-0.5 text-[20px] font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Insights */

const LEVEL = { high: "bg-red-bg text-red", medium: "bg-amber-bg text-amber", low: "bg-wash text-body" } as const;

/** What to improve, from the logs. Coach findings can be taught to the coach with one click. */
export function InsightsTab({ insights }: { insights: Insight[] }) {
  const save = useSave();
  const [taught, setTaught] = React.useState<Set<string>>(new Set());
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">
        Worked out from the last 30 days of the activity log and coach chats. &ldquo;Teach the coach&rdquo; adds the line to the coach&rsquo;s instructions (AI settings), where you can edit or remove it. The coach also sees each person&rsquo;s own week in the app, so its advice fits what they actually did.
      </p>
      {insights.length === 0 ? (
        <div className="card px-5 py-10 text-center text-[14px] text-muted">Nothing stands out yet. Findings appear once there is enough activity (a few dozen visits and sign-ups).</div>
      ) : (
        insights.map((i) => (
          <article key={i.id} className="card flex flex-wrap items-start gap-3 p-4">
            <span className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-semibold capitalize", LEVEL[i.level])}>{i.level}</span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold text-ink">{i.title}</h3>
              <p className="mt-0.5 text-[14px] text-muted">{i.detail}</p>
              {i.teach && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px] text-body">&ldquo;{i.teach}&rdquo;</p>}
            </div>
            {i.teach && (
              <Button
                size="sm"
                variant={taught.has(i.id) ? "soft" : "outline"}
                disabled={taught.has(i.id)}
                onClick={async () => {
                  await save(async () => {
                    const r = await teachCoachAction(i.teach!);
                    if (!r.ok) return;
                    setTaught((s) => new Set(s).add(i.id));
                    toast("already" in r ? "The coach already has this line." : "Added to the coach's instructions.");
                  });
                }}
              >
                <GraduationCap /> {taught.has(i.id) ? "Taught" : "Teach the coach"}
              </Button>
            )}
          </article>
        ))
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Notify */

/** An announcement in people's bells (and as push where they allowed it). */
export function NotifyTab({ users }: { users: { id: string; name: string; email: string; isDemo: boolean }[] }) {
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [href, setHref] = React.useState("/today");
  const [audience, setAudience] = React.useState<"real" | "all" | "one">("real");
  const [userId, setUserId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const send = async () => {
    if (!title.trim()) return toast.error("Give it a title.");
    if (audience === "one" && !userId) return toast.error("Pick a person.");
    setBusy(true);
    try {
      const r = await broadcastAction({ title, body, href: href.trim() || "/today", audience: audience === "one" ? { userId } : audience });
      toast(`Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}.`);
      setTitle("");
      setBody("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="card space-y-4 p-5">
        <div>
          <Label htmlFor="ann-title">Title</Label>
          <Input id="ann-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New: talk to your coach and interrupt it any time" />
        </div>
        <div>
          <Label htmlFor="ann-body">Message</Label>
          <Textarea id="ann-body" maxLength={600} rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="One or two sentences. It is shown as written, in every language." />
        </div>
        <div>
          <Label htmlFor="ann-href">Opens</Label>
          <Input id="ann-href" value={href} onChange={(e) => setHref(e.target.value)} placeholder="/today" />
        </div>
        <div>
          <Label>Send to</Label>
          <Segmented
            value={audience}
            onChange={setAudience}
            layoutId="ann-audience"
            options={[
              { value: "real", label: "Everyone" },
              { value: "all", label: "Everyone + demos" },
              { value: "one", label: "One person" },
            ]}
          />
          {audience === "one" && (
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-line bg-surface px-3 text-[14px]" aria-label="Person">
              <option value="">Pick a person…</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.email}
                  {u.isDemo ? " (demo)" : ""}
                </option>
              ))}
            </select>
          )}
        </div>
        <Button variant="accent" loading={busy} onClick={() => void send()}>
          <Send /> Send announcement
        </Button>
      </div>
      <aside className="card space-y-2 p-5 text-[13px] text-muted">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Megaphone className="size-4" /> How notifications work
        </h3>
        <p>Stored notifications appear in the bell under Updates and on the Notifications page, read on any device. People who allowed push also get them on their lock screen.</p>
        <p>Sent by themselves: a sign-in from a new device or network (always shown), a new level, a finished milestone, a streak of 3, 7, 14, 30 days and more, and missed sessions moved by the coach.</p>
        <p>People choose what they get in Settings → Notifications. Ten announcements an hour at most.</p>
      </aside>
    </div>
  );
}

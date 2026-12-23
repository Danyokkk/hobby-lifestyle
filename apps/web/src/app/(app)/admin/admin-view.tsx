"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Brain, Check, Eye, Lock, Mic, Pause, Play, Plus, RefreshCw, ThumbsDown, ThumbsUp, Trash2, Wrench, X } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import type { adminOverview,
  goalMetrics, aiAdminSettings, knowledgeList, liveConversations, recentUsers, reviewerHeartbeat, reviews } from "@/server/admin-data";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label, Segmented, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { useClientValue } from "@/lib/hooks";
import { knowledgeDeleteAction, knowledgeSaveAction, knowledgeStatusAction, liveAction, runReviewAction, saveAiSettingsAction, unlockAdminAction } from "./actions";

import type { AppStatistics, FeedRow, Insight } from "@/server/admin-stats";
import { ActivityTab, InsightsTab, NotifyTab, StatsTab } from "./admin-tabs";
import { useSave } from "@/lib/use-save";

type Live = Awaited<ReturnType<typeof liveConversations>>;
type Knowledge = Awaited<ReturnType<typeof knowledgeList>>;

export function AdminUnlock() {
  const save = useSave();
  const router = useRouter();
  const [pw, setPw] = React.useState("");
  const [bad, setBad] = React.useState(false);
  return (
    <div className="mx-auto mt-16 max-w-sm text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-wash">
        <Lock className="size-6" />
      </div>
      <h1 className="mt-5 text-[26px] font-semibold tracking-[-0.03em]">Admin</h1>
      <p className="mt-1 text-muted">Enter the admin password.</p>
      <form
        className="mt-6 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          await save(async () => {
            const ok = await unlockAdminAction(pw);
            setBad(!ok);
            if (ok) router.refresh();
          });
        }}
      >
        <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
        <Button type="submit">Open</Button>
      </form>
      {bad && <p className="mt-3 text-[14px] text-red">That password is not right.</p>}
    </div>
  );
}

function timeAgo(d: Date | string) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(d).toLocaleDateString();
}

export function AdminView({
  overview,
  live: initialLive,
  knowledge,
  runs,
  users,
  settings,
  heartbeat,
  metrics,
  stats,
  feed,
  insights,
}: {
  stats: AppStatistics;
  feed: FeedRow[];
  insights: Insight[];
  metrics?: Awaited<ReturnType<typeof goalMetrics>>;
  overview: Awaited<ReturnType<typeof adminOverview>>;
  live: Live;
  knowledge: Knowledge;
  runs: Awaited<ReturnType<typeof reviews>>;
  users: Awaited<ReturnType<typeof recentUsers>>;
  settings: Awaited<ReturnType<typeof aiAdminSettings>>;
  heartbeat: Awaited<ReturnType<typeof reviewerHeartbeat>>;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"stats" | "activity" | "insights" | "notify" | "live" | "knowledge" | "learning" | "settings" | "users">("stats");
  const [live, setLive] = React.useState(initialLive);
  const [watching, setWatching] = React.useState(true);
  const [selected, setSelected] = React.useState<string | null>(initialLive[0]?.id ?? null);
  const [reviewing, setReviewing] = React.useState(false);

  React.useEffect(() => {
    if (!watching) return;
    const id = setInterval(async () => {
      try {
        setLive(await liveAction());
      } catch {
        /* lost admin */
      }
    }, 4000);
    return () => clearInterval(id);
  }, [watching]);

  const thread = live.find((t) => t.id === selected) ?? live[0];
  const sat = overview.up + overview.down ? Math.round((overview.up / (overview.up + overview.down)) * 100) : null;

  return (
    <div>
      <PageHeader
        title="Admin"
        subtitle="The whole app: statistics, everything people do, what to improve, notifications, and the coach's conversations, learning and settings."
        actions={
          <Button
            variant="accent"
            loading={reviewing}
            onClick={async () => {
              setReviewing(true);
              const r = await runReviewAction();
              setReviewing(false);
              if ("reviewed" in r) toast(`Reviewed ${r.reviewed} messages: ${r.created} new, ${r.updated} updated`);
              else toast("error" in r ? r.error : String(r.skipped));
              router.refresh();
            }}
          >
            <Brain /> Learn now
          </Button>
        }
      />
      <LoopStatus heartbeat={heartbeat} />

      <div className="mb-6 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          ["Users", overview.users, `+${overview.newUsers} this week · ${overview.demos} demos`],
          ["Questions, 24 h", overview.msgs24, `${overview.msgsWeek} this week`],
          ["Avg. answer time", `${(overview.latency / 1000).toFixed(1)} s`, "assistant, last 7 days"],
          ["Satisfaction", sat === null ? "—" : `${sat}%`, `${overview.up} up · ${overview.down} down`],
          ["Knowledge", overview.knowledge.active, `${overview.knowledge.pending} pending · used ${overview.knowledge.uses}×`],
          ["Sessions done", overview.sessionsDone, `${overview.goals} goals`],
        ].map(([k, v, sub], i) => (
          <motion.div key={String(k)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card p-4">
            <div className="text-[12px] text-faint">{k}</div>
            <div className="mt-1 text-[26px] font-bold tracking-[-0.03em] text-ink tabular">{v}</div>
            <div className="text-[12px] text-muted">{sub}</div>
          </motion.div>
        ))}
      </div>

      {metrics && (
        <section className="card mb-6 p-5" aria-labelledby="goal-metrics">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="goal-metrics" className="text-[17px] font-semibold text-ink">Is the goal met? Last 7 days</h2>
            <span className="text-[12px] text-muted">Anonymous events: no user ids, names or text.</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {[
              ["First week seen", metrics.previews, metrics.previews ? `before an account · ${metrics.kept} kept it with one` : "no visitor on /start yet"],
              ["Plans built", metrics.onboarding, metrics.onboarding ? `${metrics.onboardingSeconds} s each on average` : "no plans built yet"],
              ["Planned and practised", `${metrics.done} / ${metrics.planned}`, metrics.rate === null ? "no sessions were due" : `${metrics.rate}% of due sessions practised`],
              ["Moved to a new slot", metrics.rescheduled, "missed sessions that rescheduled themselves"],
              ["Coach used", metrics.assistant, `${metrics.voice}% by voice · ${metrics.actions} actions in the app`],
            ].map(([k, v, sub]) => (
              <div key={String(k)}>
                <div className="text-[12px] text-faint">{k}</div>
                <div className="mt-1 text-[24px] font-bold tracking-[-0.03em] text-ink tabular">{v}</div>
                <div className="text-[12px] text-muted">{sub}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="-mx-1 mb-5 overflow-x-auto px-1 pb-1">
      <Segmented
        value={tab}
        onChange={setTab}
        layoutId="admin-tab"
        options={[
          { value: "stats", label: "Statistics" },
          { value: "activity", label: "Activity" },
          { value: "insights", label: `Insights${insights.length ? ` (${insights.length})` : ""}` },
          { value: "notify", label: "Notify" },
          { value: "live", label: "Live chats" },
          { value: "knowledge", label: `Knowledge (${knowledge.length})` },
          { value: "learning", label: "Learning runs" },
          { value: "settings", label: "AI settings" },
          { value: "users", label: "Users" },
        ]}
      />
      </div>

      {tab === "stats" && <StatsTab stats={stats} />}
      {tab === "activity" && <ActivityTab initial={feed} />}
      {tab === "insights" && <InsightsTab insights={insights} />}
      {tab === "notify" && <NotifyTab users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, isDemo: u.isDemo }))} />}

      {tab === "live" && (
        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="card max-h-[70vh] overflow-y-auto p-2">
            <div className="flex items-center justify-between px-2 py-2">
              <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                {watching && <motion.span className="size-2 rounded-full bg-red" animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1.2, repeat: Infinity }} />}
                {watching ? "Live" : "Paused"}
              </span>
              <button onClick={() => setWatching((w) => !w)} className="grid size-7 place-items-center rounded-full hover:bg-wash" aria-label={watching ? "Pause" : "Resume"}>
                {watching ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              </button>
            </div>
            <AnimatePresence initial={false}>
              {live.map((t) => {
                const down = t.messages.some((m) => m.rating === -1);
                return (
                  <motion.button layout key={t.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} onClick={() => setSelected(t.id)} className={cn("w-full rounded-2xl p-3 text-left transition", thread?.id === t.id ? "bg-wash" : "hover:bg-surface-2")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-medium text-ink">{t.title}</span>
                      <span className="shrink-0 text-[11px] text-faint">{timeAgo(t.updatedAt)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                      {t.userName}
                      {t.isDemo && <Badge className="h-5">demo</Badge>}
                      {down && <Badge tone="red" className="h-5"><ThumbsDown className="size-3" aria-label="Rated down" /></Badge>}
                      <span className="ml-auto">{t.messages.length} msgs</span>
                    </div>
                  </motion.button>
                );
              })}
            </AnimatePresence>
            {!live.length && <p className="p-4 text-[14px] text-muted">No conversations yet.</p>}
          </div>
          <div className="card max-h-[70vh] overflow-y-auto p-5">
            {thread ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <Eye className="size-4" /> {thread.userName} · {thread.messages[0]?.page}
                </div>
                {thread.messages.map((m) => (
                  <div key={m.id} className={cn("rounded-2xl p-3.5 text-[14px]", m.role === "user" ? "bg-ink text-on-ink" : "border border-line")}>
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] opacity-70">
                      <span className="font-semibold uppercase tracking-wide">{m.role}</span>
                      {m.voice && <span className="inline-flex items-center gap-0.5"><Mic className="size-3" /> voice</span>}
                      {m.latencyMs ? <span>{(m.latencyMs / 1000).toFixed(1)} s</span> : null}
                      {m.rating === 1 && <ThumbsUp className="size-3 text-green" />}
                      {m.rating === -1 && <ThumbsDown className="size-3 text-red" />}
                      {m.reviewed && <span>· learned</span>}
                      <span className="ml-auto">{timeAgo(m.createdAt)}</span>
                    </div>
                    {m.toolCalls.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1">
                        {m.toolCalls.map((tc, i) => (
                          <span key={i} title={tc.result} className="inline-flex items-center gap-1 rounded-full bg-accent-wash px-2 py-0.5 text-[11px] font-medium text-accent-deep">
                            <Wrench className="size-3" /> {tc.name}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted">Pick a conversation.</p>
            )}
          </div>
        </div>
      )}

      {tab === "knowledge" && <KnowledgeTab knowledge={knowledge} />}

      {tab === "learning" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-3">
            {runs.map((r) => (
              <div key={r.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.ok ? "green" : "red"}>{r.ok ? "Done" : "Failed"}</Badge>
                  <span className="text-[13px] text-muted">{timeAgo(r.startedAt)}</span>
                  <span className="ml-auto text-[13px] text-muted">
                    {r.messages} messages → {r.created} new, {r.updated} updated
                  </span>
                </div>
                {r.summary && <p className="mt-3 text-[14px] text-body">{r.summary}</p>}
                {r.insights.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.insights.map((i, k) => (
                      <span key={k} title={i.note} className="rounded-full border border-line px-3 py-1 text-[12px] text-body">
                        {i.topic} · {i.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {!runs.length && <p className="text-muted">The first learning run starts once a few conversations come in (or press Learn now).</p>}
          </div>
          <div className="card h-fit p-5">
            <h3 className="mb-3 text-[15px] font-semibold">Questions per day</h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.perDay}>
                  <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12 }} />
                  <Bar dataKey="n" fill="var(--accent)" radius={[6, 6, 2, 2]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-3 text-[13px] text-muted">
              How it learns: every 10 minutes the reviewer reads new conversations (only from users who allow it), writes FAQ answers, coaching tips and corrections for thumbs-down answers, and finds product insights. Entries above the confidence threshold go live by themselves; the rest wait for you in Knowledge.
            </p>
          </div>
        </div>
      )}

      {tab === "settings" && <SettingsTab settings={settings} />}

      {tab === "users" && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-[14px]">
            <thead className="border-b border-line text-left text-[12px] text-faint">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">XP</th>
                <th className="px-4 py-3 font-medium">Learning</th>
                <th className="px-4 py-3 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 text-ink">
                    {u.name} {u.isDemo && <Badge className="ml-1 h-5">demo</Badge>}
                  </td>
                  <td className="px-4 py-3 text-muted">{u.isDemo ? "—" : u.email}</td>
                  <td className="px-4 py-3 tabular">{u.xp ?? 0}</td>
                  <td className="px-4 py-3">{u.learning ? <Check className="size-4 text-green" /> : <X className="size-4 text-faint" />}</td>
                  <td className="px-4 py-3 text-muted">{timeAgo(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function KnowledgeTab({ knowledge }: { knowledge: Knowledge }) {
  const save = useSave();
  const router = useRouter();
  const [filter, setFilter] = React.useState<"all" | "active" | "pending" | "disabled">("all");
  const [edit, setEdit] = React.useState<{ id?: string; kind: string; title: string; content: string } | null>(null);
  const list = knowledge.filter((k) => filter === "all" || k.status === filter);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented value={filter} onChange={setFilter} layoutId="kn-filter" options={["all", "active", "pending", "disabled"].map((v) => ({ value: v as "all", label: v }))} />
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEdit({ kind: "faq", title: "", content: "" })}>
          <Plus /> Teach it something
        </Button>
      </div>
      <AnimatePresence>
        {edit && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="card mb-4 space-y-3 overflow-hidden p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              await save(async () => {
                await knowledgeSaveAction(edit);
                setEdit(null);
                toast("Saved. The coach uses it from the next answer.");
                router.refresh();
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
              <div>
                <Label>Kind</Label>
                <select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} className="h-11 w-full rounded-2xl border border-line-strong bg-surface px-3 text-ink">
                  {["faq", "tip", "correction", "insight"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Title or question</Label>
                <Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required />
              </div>
            </div>
            <div>
              <Label>Answer</Label>
              <Textarea value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} required />
            </div>
            <div className="flex gap-2">
              <Button type="submit">Save</Button>
              <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
                Cancel
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((k) => (
          <motion.div layout key={k.id} className={cn("card p-5", k.status === "disabled" && "opacity-55")}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={k.kind === "correction" ? "red" : k.kind === "insight" ? "amber" : k.kind === "tip" ? "green" : "accent"}>{k.kind}</Badge>
              <Badge tone={k.status === "active" ? "ink" : "neutral"}>{k.status}</Badge>
              <span className="text-[12px] text-faint">
                {Math.round(k.confidence * 100)}% · used {k.uses}× · {k.createdBy}
              </span>
            </div>
            <div className="mt-3 font-semibold text-ink">{k.title}</div>
            <p className="mt-1 whitespace-pre-wrap text-[14px] text-body">{k.content}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {k.status !== "active" && (
                <Button size="sm" variant="soft" onClick={() => save(async () => { await knowledgeStatusAction(k.id, "active"); router.refresh(); })}>
                  <Check /> Approve
                </Button>
              )}
              {k.status !== "disabled" && (
                <Button size="sm" variant="ghost" onClick={() => save(async () => { await knowledgeStatusAction(k.id, "disabled"); router.refresh(); })}>
                  Disable
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setEdit({ id: k.id, kind: k.kind, title: k.title, content: k.content })}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" className="text-faint" onClick={() => save(async () => { await knowledgeDeleteAction(k.id); router.refresh(); })}>
                <Trash2 />
              </Button>
            </div>
          </motion.div>
        ))}
        {!list.length && <p className="text-muted">Nothing here yet.</p>}
      </div>
    </div>
  );
}

function SettingsTab({ settings }: { settings: Awaited<ReturnType<typeof aiAdminSettings>> }) {
  const save = useSave();
  const [s, setS] = React.useState(settings);
  const [saving, setSaving] = React.useState(false);
  const efforts = ["none", "minimal", "low", "medium", "high"];
  return (
    <form
      className="card max-w-3xl space-y-5 p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        if (await save(() => saveAiSettingsAction(s))) toast("Saved. Applies within 15 seconds.");
        setSaving(false);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Model</Label>
          <Input value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })} />
        </div>
        <div>
          <Label>API base URL (any OpenAI-compatible gateway)</Label>
          <Input value={s.baseUrl} placeholder="https://api.openai.com/v1" onChange={(e) => setS({ ...s, baseUrl: e.target.value })} />
        </div>
        <div>
          <Label>Assistant effort (lower = faster)</Label>
          <select value={s.assistantEffort} onChange={(e) => setS({ ...s, assistantEffort: e.target.value })} className="h-11 w-full rounded-2xl border border-line-strong bg-surface px-3 text-ink">
            {efforts.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <Label>Planner effort</Label>
          <select value={s.plannerEffort} onChange={(e) => setS({ ...s, plannerEffort: e.target.value })} className="h-11 w-full rounded-2xl border border-line-strong bg-surface px-3 text-ink">
            {efforts.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <Label>Auto-approve learned knowledge at confidence ≥</Label>
          <Input type="number" step="0.05" min="0" max="1" value={s.autoApprove} onChange={(e) => setS({ ...s, autoApprove: Number(e.target.value) })} />
        </div>
        <div>
          <Label>Learn after this many new messages</Label>
          <Input type="number" min="1" value={s.minBatch} onChange={(e) => setS({ ...s, minBatch: Number(e.target.value) })} />
        </div>
      </div>
      <div>
        <Label>Extra instructions for the assistant</Label>
        <Textarea value={s.instructions} onChange={(e) => setS({ ...s, instructions: e.target.value })} placeholder="e.g. Mention the weekend guitar meetup when people ask about community." />
      </div>
      <Button type="submit" loading={saving}>
        <RefreshCw /> Save settings
      </Button>
    </form>
  );
}

/** Proof the learning loop runs by itself: when the reviewer last checked and what it did. */
function LoopStatus({ heartbeat }: { heartbeat: { at: string; outcome: string } | null }) {
  const nowMin = useClientValue(() => Math.floor(Date.now() / 60_000), 0); // minute steps: a stable snapshot
  if (!heartbeat) return <div className="mb-5 text-[13px] text-muted">Automatic learning: waiting for its first check (runs a minute after start, then every 10 minutes).</div>;
  const min = nowMin ? Math.max(0, nowMin - Math.floor(Date.parse(heartbeat.at) / 60_000)) : 0;
  const late = nowMin > 0 && min > 25;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-muted">
      <span className={cn("size-2 rounded-full", late ? "bg-amber" : "animate-pulse bg-green")} />
      <span className="font-medium text-ink">Automatic learning {late ? "has not checked lately" : "is on"}</span>
      <span>· checked {min === 0 ? "just now" : `${min} min ago`} · {heartbeat.outcome}</span>
    </div>
  );
}

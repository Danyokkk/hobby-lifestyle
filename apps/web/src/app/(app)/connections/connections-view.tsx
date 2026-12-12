"use client";
import { CALENDAR_SCOPES } from "@/lib/google-scopes";
import { useT, useLocale } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Bot, CalendarCheck2, Check, Copy, KeyRound, RefreshCw, Sparkles, Terminal, Trash2, Unplug } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { PageHeader } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { bigCelebration } from "@/lib/celebrate";
import { cn } from "@/lib/utils";
import { createTokenAction, disconnectAppAction, disconnectCalendarAction, revokeTokenAction, syncNowAction } from "./actions";

type App = { clientId: string; name: string; uri: string | null; createdAt: Date | null };
import { useSynced } from "@/lib/hooks";

type Cal = { connected: boolean; hasGoogle: boolean; status: string; lastSyncAt: Date | null; lastError: string; calendarId: string };
type Tok = { id: string; name: string; prefix: string; createdAt: Date; lastUsedAt: Date | null };


/** "5 minutes ago" in the app's language. */
function ago(d: Date | null, locale: string, t: (text: string) => string) {
  if (!d) return t("never");
  const s = Math.round((new Date(d).getTime() - Date.now()) / 1000);
  if (Math.abs(s) < 60) return t("just now");
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(s) < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (Math.abs(s) < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return new Date(d).toLocaleDateString(locale);
}

function CopyBox({ value, label }: { value: string; label?: string }) {
  const t = useT();
  const [done, setDone] = React.useState(false);
  return (
    <div className="group relative">
      {label && <div className="mb-1.5 text-[12px] font-medium text-muted">{label}</div>}
      <pre tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 rounded-2xl border border-line bg-surface-2 p-3.5 pr-12 font-mono text-[12.5px] leading-relaxed text-ink">{value}</pre>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }}
        className="absolute right-2 top-2 grid size-8 place-items-center rounded-xl border border-line bg-surface text-muted transition hover:text-ink"
        style={label ? { top: 30 } : undefined}
        aria-label={t("Copy")}
      >
        {done ? <Check className="size-4 text-green" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}

const CLIENTS = ["ChatGPT", "Claude", "Gemini", "Cursor", "OpenClaw", "CLI"] as const;

export function ConnectionsView({ base, googleEnabled, calendar, tokens, apps = [], justConnected, isDemo }: { base: string; googleEnabled: boolean; calendar: Cal; tokens: Tok[]; apps?: App[]; justConnected: boolean; isDemo: boolean }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [cal, setCal] = useSynced(calendar);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [fresh, setFresh] = React.useState<string | null>(null);
  const [tokenName, setTokenName] = React.useState("");
  const [client, setClient] = React.useState<(typeof CLIENTS)[number]>("ChatGPT");
  const [confirmOff, setConfirmOff] = React.useState(false);

  React.useEffect(() => {
    if (justConnected && calendar.connected) {
      bigCelebration();
      toast(t("Google Calendar connected"), { description: t("Your sessions are being added now.") });
      // If this first sync fails, the regular background sync adds the sessions later.
      void syncNowAction()
        .then((r) => setCal(r.status))
        .catch(() => {})
        .finally(() => router.replace("/connections"));
    }
  }, [justConnected, calendar.connected, router, setCal, t]);

  const token = fresh ?? "hl_YOUR_TOKEN";
  const mcpUrl = `${base}/api/mcp`;
  const snippets: Record<(typeof CLIENTS)[number], { steps: string[]; code: { label: string; value: string }[] }> = {
    ChatGPT: {
      steps: [
        "Settings → Apps & Connectors → Advanced → turn on Developer mode.",
        "Create → name it Hobby Lifestyle → paste the URL below → Authentication: OAuth → Create. Sign in to Hobby Lifestyle and press Allow.",
        "In a chat, pick Hobby Lifestyle from + → ask “What should I practise tonight?”",
      ],
      code: [
        { label: "MCP server URL", value: mcpUrl },
        { label: "Or without signing in: the URL with your token (Authentication: none)", value: `${mcpUrl}/${token}` },
      ],
    },
    Claude: {
      steps: [
        "Claude (web or desktop): Settings → Connectors → Add custom connector → paste the URL → Connect. Sign in to Hobby Lifestyle and press Allow.",
        "Claude Code: run the command below, then type /mcp and choose Authenticate.",
      ],
      code: [
        { label: "Connector URL", value: mcpUrl },
        { label: "Claude Code", value: `claude mcp add --transport http hobby-lifestyle ${mcpUrl}` },
        { label: "Or with a token instead of signing in", value: `claude mcp add --transport http hobby-lifestyle ${mcpUrl} --header "Authorization: Bearer ${token}"` },
      ],
    },
    Gemini: {
      steps: [
        "Gemini app: Customize → Connected Apps → + Custom → Cloud MCP → paste the URL → Next. Sign in to Hobby Lifestyle and press Allow.",
        "Gemini CLI: add this to ~/.gemini/settings.json, then run gemini and type /mcp.",
      ],
      code: [
        { label: "MCP server URL", value: mcpUrl },
        { label: "~/.gemini/settings.json", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { httpUrl: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } }, null, 2) },
      ],
    },
    Cursor: {
      steps: [
        "Cursor → Settings → Tools & MCP → Add Custom MCP, paste this into mcp.json. Then press Connect next to Hobby Lifestyle and sign in.",
        "Prefer a token? Use the second version instead.",
      ],
      code: [
        { label: "~/.cursor/mcp.json", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { url: mcpUrl } } }, null, 2) },
        { label: "With a token", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { url: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } }, null, 2) },
      ],
    },
    OpenClaw: {
      steps: [
        "Run this where OpenClaw runs (2026.6 or newer), then check it: the probe lists the Hobby Lifestyle tools.",
        "Then ask your OpenClaw agent “What should I practise tonight?”. Any other stdio MCP client works through mcp-remote.",
      ],
      code: [
        { label: "Add the server", value: `openclaw mcp add hobby-lifestyle --url ${mcpUrl}/${token} --transport streamable-http` },
        { label: "Check it", value: "openclaw mcp doctor hobby-lifestyle --probe" },
        { label: "Other stdio clients", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { command: "npx", args: ["-y", "mcp-remote", `${mcpUrl}/${token}`] } } }, null, 2) },
      ],
    },
    CLI: {
      steps: ["Install it once with Node 22+, sign in with your token, then try: today, week, done <id>, move <id> <date> <time>, ask \"…\"."],
      code: [
        { label: "Install", value: "npm install -g https://github.com/Danyokkk/hobby-lifestyle/archive/refs/heads/main.tar.gz" },
        { label: "Sign in once", value: `hobby login ${token}` },
        { label: "Use it", value: `hobby today\nhobby ask "move tonight's session to tomorrow 19:00"` },
      ],
    },
  };

  const connect = async () => {
    setBusy("connect");
    const r = cal.hasGoogle
      ? await authClient.linkSocial({ provider: "google", scopes: CALENDAR_SCOPES, callbackURL: "/connections?connected=1" })
      : await authClient.linkSocial({ provider: "google", scopes: CALENDAR_SCOPES, callbackURL: "/connections?connected=1" });
    if (r?.error) {
      setBusy(null);
      toast.error(r.error.message ?? "Google did not answer. Try again.");
    }
  };

  const statusBadge = !cal.connected ? (
    <Badge>{t("Not connected")}</Badge>
  ) : cal.status === "ok" || cal.status === "new" || cal.status === "syncing" ? (
    <Badge tone="green">
      <Check /> {t("Connected · synced")}{" "}{ago(cal.lastSyncAt, locale, t)}
    </Badge>
  ) : cal.status === "setup" ? (
    <Badge tone="amber">{t("Calendar API is off in Google Cloud")}</Badge>
  ) : (
    <Badge tone="red">{t("Needs attention")}</Badge>
  );

  return (
    <div>
      <PageHeader eyebrow={t("Connections")} title={t("Plug in your world")} subtitle={t("Your plan lives in Google Calendar, and any AI you use can read and change it.")} />

      {/* Google Calendar */}
      <motion.section initial={{ y: 10 }} animate={{ y: 0 }} className="card mb-5 overflow-hidden p-0" data-tour="google">
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-wash">
                <CalendarCheck2 className="size-6 text-ink" />
              </span>
              <div>
                <h2 className="text-[19px] font-semibold">{t("Google Calendar")}</h2>
                <div className="mt-1">{statusBadge}</div>
              </div>
            </div>
            <p className="mt-4 max-w-xl text-[15px] text-muted">
              {t("One click. Hobby Lifestyle makes its own calendar, called")}{" "}<b className="text-ink">{t("Hobby Lifestyle")}</b>{t(", and keeps it in sync both ways: move or delete an event in Google and your plan follows. It never touches your other calendars.")}</p>
            {cal.status === "setup" && (
              <p className="mt-3 rounded-2xl bg-amber-bg p-3 text-[13px] text-amber">
                {t("Google says the Calendar API is switched off for this app. The owner turns it on in Google Cloud Console → APIs & Services → Google Calendar API → Enable. Then press Sync now.")}</p>
            )}
            {cal.connected && cal.status === "error" && cal.lastError && <p className="mt-3 rounded-2xl bg-red-bg p-3 text-[13px] text-red">{cal.lastError}</p>}
            {cal.connected && cal.status === "reconnect" && <p className="mt-3 rounded-2xl bg-red-bg p-3 text-[13px] text-red">{t("Google asked to connect again. Press Reconnect.")}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              {!googleEnabled ? (
                <p className="text-[14px] text-muted">{t("Google sign-in is not set up on this server.")}</p>
              ) : !cal.connected || cal.status === "reconnect" ? (
                <Button variant="accent" size="lg" loading={busy === "connect"} onClick={connect} disabled={isDemo} data-guide="connect-google">
                  <CalendarCheck2 /> {cal.status === "reconnect" ? t("Reconnect") : t("Connect Google Calendar")}
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    loading={busy === "sync"}
                    onClick={async () => {
                      setBusy("sync");
                      try {
                        const r = await syncNowAction();
                        setCal(r.status);
                        if (r.result && !["error", "reconnect", "setup"].includes(r.status.status)) toast(`Synced: ${r.result.pushed} written, ${r.result.pulled} changes from Google`);
                        else toast.error(t("Sync did not finish. Try again in a moment."));
                      } catch {
                        toast.error(t("Sync did not finish. Try again in a moment."));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    <RefreshCw /> {t("Sync now")}</Button>
                  {confirmOff ? (
                    <>
                      <Button variant="danger" onClick={async () => { await disconnectCalendarAction(true); toast(t("Disconnected and the Hobby Lifestyle calendar was removed")); router.refresh(); }}>
                        {t("Disconnect and remove the calendar")}</Button>
                      <Button variant="ghost" onClick={async () => { await disconnectCalendarAction(false); toast(t("Disconnected; the calendar stays in Google")); router.refresh(); }}>
                        {t("Disconnect, keep it")}</Button>
                    </>
                  ) : (
                    <Button variant="ghost" onClick={() => setConfirmOff(true)}>
                      <Unplug /> {t("Disconnect")}</Button>
                  )}
                </>
              )}
            </div>
            {isDemo && <p className="mt-3 text-[13px] text-faint">{t("Demo accounts cannot connect a calendar. Create your own account to try it.")}</p>}
          </div>
          <div className="rounded-[20px] bg-surface-2 p-5">
            {[
              ["Connect", "Pick your Google account and allow “calendars made by this app”."],
              ["Sessions appear", "Every session lands in the Hobby Lifestyle calendar with its steps and a link to the lesson."],
              ["Change it anywhere", "Drag it in Google or in the app: both stay the same, within minutes."],
            ].map(([title, d], i) => (
              <motion.div key={title} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08 }} className="flex gap-3 py-2">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold", cal.connected && i === 0 ? "bg-green text-white" : "bg-ink text-on-ink")}>{cal.connected && i === 0 ? <Check className="size-3.5" aria-label={t("Done")} /> : i + 1}</span>
                <div>
                  <div className="text-[14px] font-semibold text-ink">{t(title!)}</div>
                  <div className="text-[13px] text-muted">{t(d!)}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* AI tools */}
      <motion.section initial={{ y: 10 }} animate={{ y: 0 }} transition={{ delay: 0.08 }} className="card p-6" data-tour="mcp">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-wash">
            <Bot className="size-6 text-ink" />
          </span>
          <div>
            <h2 className="text-[19px] font-semibold">{t("Your AI, any AI")}</h2>
            <p className="text-[14px] text-muted">{t("Connect ChatGPT, Claude, Gemini, Cursor or OpenClaw over MCP, or automate with the CLI and API.")}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-ink">
              <KeyRound className="size-4" /> {t("1. Create a personal token")}</div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy("token");
                const t = await createTokenAction(tokenName || client);
                setFresh(t.token);
                setTokenName("");
                setBusy(null);
                router.refresh();
              }}
              className="flex gap-2"
            >
              <Input value={tokenName} onChange={(e) => setTokenName(e.target.value)} placeholder={`Name, e.g. ${client}`} className="h-10" />
              <Button type="submit" loading={busy === "token"}>
                {t("Create")}</Button>
            </form>
            <AnimatePresence>
              {fresh && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-3 overflow-hidden">
                  <div className="rounded-2xl border border-accent-line bg-accent-wash p-3 text-[13px] text-accent-deep">{t("Copy it now: it is shown only once. The setups on the right already include it.")}</div>
                  <div className="mt-2">
                    <CopyBox value={fresh} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mt-4 space-y-2">
              {tokens.map((tok) => (
                <div key={tok.id} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                  <KeyRound className="size-4 text-faint" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium text-ink">{tok.name}</div>
                    <div className="font-mono text-[12px] text-faint">
                      {tok.prefix}… · {t("used {when}", { when: ago(tok.lastUsedAt, locale, t) })}
                    </div>
                  </div>
                  <button onClick={async () => { await revokeTokenAction(tok.id); toast(t("Token revoked")); router.refresh(); }} className="grid size-8 place-items-center rounded-full text-faint hover:bg-wash hover:text-red" aria-label={t("Revoke")}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            {apps.length > 0 && (
              <div className="mt-5" data-guide="connected-apps">
                <div className="mb-2 text-[13px] font-semibold text-ink">{t("Apps you signed in to")}</div>
                <div className="space-y-2">
                  {apps.map((a) => (
                    <div key={a.clientId} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                      <Sparkles className="size-4 text-accent" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium text-ink">{a.name}</div>
                        <div className="text-[12px] text-faint">{t("Connected {when}", { when: ago(a.createdAt, locale, t) })}</div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={async () => { await disconnectAppAction(a.clientId); toast(t("{app} is disconnected", { app: a.name })); router.refresh(); }}>
                        {t("Disconnect")}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="mb-2 text-[14px] font-semibold text-ink">{t("2. Add it to your AI")}</div>
            <div className="mb-4 flex flex-wrap gap-1.5">
              {CLIENTS.map((c) => (
                <button key={c} onClick={() => setClient(c)} className={cn("relative h-9 rounded-full px-4 text-[13px] font-medium transition", client === c ? "text-on-ink" : "border border-line text-body hover:border-line-strong")}>
                  {client === c && <motion.span layoutId="client-pill" className="absolute inset-0 rounded-full bg-ink" />}
                  <span className="relative inline-flex items-center gap-1.5">
                    {c === "CLI" && <Terminal className="size-3.5" />}
                    {c}
                  </span>
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={client} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="space-y-4">
                <ol className="space-y-1.5 text-[14px] text-body">
                  {snippets[client].steps.map((s, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-faint">{i + 1}.</span> {t(s)}
                    </li>
                  ))}
                </ol>
                {snippets[client].code.map((c) => (
                  <CopyBox key={c.label} label={t(c.label)} value={c.value} />
                ))}
                <p className="text-[13px] text-faint">{t("Tools available: get_overview, list_sessions, move_session, complete_session, skip_session, add_session, create_habit, create_goal.")}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </motion.section>
    </div>
  );
}

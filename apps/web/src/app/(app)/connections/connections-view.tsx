"use client";
import { CALENDAR_SCOPES } from "@/lib/google-scopes";
import { useT, useLocale } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { CalendarCheck2, Check, Copy, KeyRound, RefreshCw, Trash2, Unplug } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { bigCelebration } from "@/lib/celebrate";
import { cn } from "@/lib/utils";
import { createTokenAction, disconnectAppAction, disconnectCalendarAction, revokeTokenAction, syncNowAction } from "./actions";

type App = { clientId: string; name: string; uri: string | null; createdAt: Date | null };
import { useSynced } from "@/lib/hooks";
import { useSave } from "@/lib/use-save";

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
  const save = useSave();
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
  const snippets: Record<(typeof CLIENTS)[number], { steps: string[]; needsToken?: boolean; code: { label: string; value: string; token?: boolean }[] }> = {
    ChatGPT: {
      steps: [
        "Settings → Apps & Connectors → Advanced → turn on Developer mode.",
        "Create → name it Hobby Lifestyle → paste the URL below → Authentication: OAuth → Create. Sign in to Hobby Lifestyle and press Allow.",
        "In a chat, pick Hobby Lifestyle from + → ask “What should I practise tonight?”",
      ],
      code: [
        { label: "MCP server URL", value: mcpUrl },
        { token: true, label: "Or without signing in: the URL with your token (Authentication: none)", value: `${mcpUrl}/${token}` },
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
        { token: true, label: "Or with a token instead of signing in", value: `claude mcp add --transport http hobby-lifestyle ${mcpUrl} --header "Authorization: Bearer ${token}"` },
      ],
    },
    Gemini: {
      steps: [
        "Gemini app: Customize → Connected Apps → + Custom → Cloud MCP → paste the URL → Next. Sign in to Hobby Lifestyle and press Allow.",
        "Gemini CLI: add this to ~/.gemini/settings.json, then run gemini and type /mcp.",
      ],
      code: [
        { label: "MCP server URL", value: mcpUrl },
        { token: true, label: "~/.gemini/settings.json", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { httpUrl: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } }, null, 2) },
      ],
    },
    Cursor: {
      steps: [
        "Cursor → Settings → Tools & MCP → Add Custom MCP, paste this into mcp.json. Then press Connect next to Hobby Lifestyle and sign in.",
      ],
      code: [
        { label: "~/.cursor/mcp.json", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { url: mcpUrl } } }, null, 2) },
        { token: true, label: "With a token", value: JSON.stringify({ mcpServers: { "hobby-lifestyle": { url: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } }, null, 2) },
      ],
    },
    OpenClaw: {
      needsToken: true,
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
      needsToken: true,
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
      <Check /> {t("Connected, updated {when}", { when: ago(cal.lastSyncAt, locale, t) })}
    </Badge>
  ) : cal.status === "setup" ? (
    <Badge tone="amber">{t("Calendar API is off in Google Cloud")}</Badge>
  ) : (
    <Badge tone="red">{t("Needs attention")}</Badge>
  );

  const setup = snippets[client];

  return (
    <div>
      <PageHeader title={t("Connected apps")} subtitle={t("Your sessions in the calendar you already use, and your plan inside the AI you already talk to. Both are optional.")} />

      {/* Google Calendar */}
      <section className="panel mb-5 p-5 sm:p-8" data-tour="google">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="text-[24px] font-semibold tracking-[-0.03em]">{t("Google Calendar")}</h2>
          {statusBadge}
        </div>
        <p className="mt-2.5 max-w-2xl text-[16px] leading-relaxed text-muted">
          {t("Every session appears in a calendar of its own, called Hobby Lifestyle. Move one in Google and your plan follows; new plans keep clear of your other appointments. Your other calendars are never changed.")}
        </p>
            {cal.status === "setup" && (
              <p className="mt-3 rounded-2xl bg-amber-bg p-3 text-[13px] text-amber">
                {t("Google says the Calendar API is switched off for this app. The owner turns it on in Google Cloud Console → APIs & Services → Google Calendar API → Enable. Then press Update now.")}</p>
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
                        if (r.result && !["error", "reconnect", "setup"].includes(r.status.status)) toast(t("Google Calendar is up to date"));
                        else toast.error(t("The update did not finish. Try again in a moment."));
                      } catch {
                        toast.error(t("The update did not finish. Try again in a moment."));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    <RefreshCw /> {t("Update now")}</Button>
                  {confirmOff ? (
                    <>
                      <Button variant="danger" onClick={() => save(async () => { await disconnectCalendarAction(true); toast(t("Disconnected and the Hobby Lifestyle calendar was removed")); router.refresh(); })}>
                        {t("Disconnect and remove the calendar")}</Button>
                      <Button variant="ghost" onClick={() => save(async () => { await disconnectCalendarAction(false); toast(t("Disconnected; the calendar stays in Google")); router.refresh(); })}>
                        {t("Disconnect, keep it")}</Button>
                    </>
                  ) : (
                    <Button variant="ghost" onClick={() => setConfirmOff(true)}>
                      <Unplug /> {t("Disconnect")}</Button>
                  )}
                </>
              )}
            </div>
            {isDemo && cal.status !== "setup" && <p className="mt-3 text-[14px] text-muted">{t("A demo cannot connect a calendar. Your own account can.")}</p>}
      </section>

      {/* AI tools */}
      <section className="panel p-5 sm:p-8" data-tour="mcp">
        <h2 className="text-[24px] font-semibold tracking-[-0.03em]">{t("The AI you already use")}</h2>
        <p className="mt-2.5 max-w-2xl text-[16px] leading-relaxed text-muted">{t("Ask it “What should I practise tonight?” and it reads your plan, moves sessions and adds new ones. Pick yours:")}</p>
        <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label={t("The AI you already use")}>
          {CLIENTS.map((c) => (
            <button key={c} role="radio" aria-checked={client === c} onClick={() => setClient(c)} className={cn("h-10 rounded-full border px-4 text-[14px] font-medium transition", client === c ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-surface text-body hover:text-ink")}>
              {c === "CLI" ? t("Terminal") : c}
            </button>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 lg:grid-cols-2">
          <ol className="space-y-3 text-[15px] leading-relaxed text-body">
            {setup.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-wash text-[13px] font-semibold text-ink">{i + 1}</span>
                <span className="min-w-0">{t(step)}</span>
              </li>
            ))}
          </ol>
          <div className="min-w-0 space-y-4">
            {setup.code
              .filter((x) => !x.token)
              .map((x) => (
                <CopyBox key={x.label} label={t(x.label)} value={x.value} />
              ))}
          </div>
        </div>
        <details key={client} open={setup.needsToken || Boolean(fresh)} className="mt-6 border-t border-line pt-5" data-guide="tokens">
          <summary className="tap cursor-pointer text-[15px] font-medium text-ink">{setup.needsToken ? t("Your token") : t("Use a token instead of signing in")}</summary>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 lg:grid-cols-2">
            <div className="min-w-0">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy("token");
                await save(async () => {
                  const made = await createTokenAction(tokenName || client);
                  setFresh(made.token);
                  setTokenName("");
                  router.refresh();
                });
                setBusy(null);
              }}
              className="flex gap-2"
            >
              <Input value={tokenName} onChange={(e) => setTokenName(e.target.value)} aria-label={t("Name of the token")} placeholder={client} className="max-w-60" />
              <Button type="submit" className="h-11" variant="outline" loading={busy === "token"}>
                {t("Create a token")}</Button>
            </form>
            <AnimatePresence>
              {fresh && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-3 overflow-hidden">
                  <div className="rounded-2xl border border-accent-line bg-accent-wash p-3 text-[13px] text-accent-deep">{t("Copy it now: it is shown only once. The setup below already includes it.")}</div>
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
                    <div className="font-mono text-[12px] text-muted">
                      {tok.prefix}…, {t("used {when}", { when: ago(tok.lastUsedAt, locale, t) })}
                    </div>
                  </div>
                  <button onClick={() => save(async () => { await revokeTokenAction(tok.id); toast(t("Token revoked")); router.refresh(); })} className="grid size-8 place-items-center rounded-full text-faint hover:bg-wash hover:text-red" aria-label={t("Revoke")}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            </div>
            <div className="min-w-0 space-y-4">
              {setup.code
                .filter((x) => x.token)
                .map((x) => (
                  <CopyBox key={x.label} label={t(x.label)} value={x.value} />
                ))}
            </div>
          </div>
        </details>
        {apps.length > 0 && (
          <div className="mt-6 border-t border-line pt-5" data-guide="connected-apps">
            <h3 className="text-[15px] font-medium text-ink">{t("Apps you signed in to")}</h3>
            <ul className="mt-2 divide-y divide-line">
              {apps.map((a) => (
                <li key={a.clientId} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink">{a.name}</span>
                    <span className="block text-[13px] text-muted">{t("Connected {when}", { when: ago(a.createdAt, locale, t) })}</span>
                  </span>
                  <Button variant="soft" size="sm" onClick={() => save(async () => { await disconnectAppAction(a.clientId); toast(t("{app} is disconnected", { app: a.name })); router.refresh(); })}>
                    {t("Disconnect")}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

"use client";
import { hostOf } from "@/lib/utils";
import * as React from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { CalendarClock, Check, ListChecks, Sparkles, Target, X } from "lucide-react";
import { authClient, signOut } from "@/lib/auth-client";
import { useT } from "@/lib/i18n-client";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/primitives";
import { Logo } from "@/components/shell/logo";

type PublicClient = { client_name?: string; logo_uri?: string; client_uri?: string };

export function ConsentView({ clientId, who }: { clientId: string; scope: string; who: { name: string; email: string } }) {
  const t = useT();
  const router = useRouter();
  const [client, setClient] = React.useState<PublicClient | null>(null);
  const [busy, setBusy] = React.useState<"allow" | "deny" | null>(null);
  const [problem, setProblem] = React.useState("");

  React.useEffect(() => {
    if (!clientId) return;
    authClient
      .$fetch<PublicClient>("/oauth2/public-client", { method: "GET", query: { client_id: clientId } })
      .then((r) => setClient(r.data ?? {}))
      .catch(() => setClient({}));
  }, [clientId]);

  const decide = async (accept: boolean) => {
    setBusy(accept ? "allow" : "deny");
    setProblem("");
    // The page's signed query is added by the OAuth client plugin; the answer redirects back to the app.
    const r = await authClient.$fetch<{ url?: string }>("/oauth2/consent", { method: "POST", body: { accept } });
    if (r.error) {
      setBusy(null);
      setProblem(r.error.message ?? t("That did not work. Start connecting again from the app."));
    }
  };

  const name = client?.client_name || t("An AI app");
  const can = [
    { icon: Target, text: t("See your goals, plans, habits and progress") },
    { icon: CalendarClock, text: t("Move, add, complete or skip sessions") },
    { icon: ListChecks, text: t("Create new goals and habits for you") },
  ];

  return (
    <main className="grid h-dvh place-items-center overflow-y-auto bg-surface-2 px-5 py-8">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-[420px] rounded-[28px] border border-line bg-surface p-6 shadow-[var(--shadow-float)] sm:p-7">
        <div className="flex items-center justify-center gap-3">
          {client?.logo_uri ? (
            // eslint-disable-next-line @next/next/no-img-element -- the app's own logo, any host
            <img src={client.logo_uri} alt="" className="size-12 rounded-2xl border border-line object-cover" />
          ) : (
            <span className="grid size-12 place-items-center rounded-2xl bg-wash">
              <Sparkles className="size-6 text-ink" />
            </span>
          )}
          <span className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="size-1.5 rounded-full bg-line-strong" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />
            ))}
          </span>
          <Logo size={48} />
        </div>
        <h1 className="mt-5 text-center text-[24px] font-bold leading-tight tracking-[-0.03em] text-ink">{t("{app} wants to use your Hobby Lifestyle", { app: name })}</h1>
        {client?.client_uri && <p className="mt-1 text-center text-[13px] text-faint">{hostOf(client.client_uri)}</p>}
        <ul className="mt-5 space-y-2.5">
          {can.map((c) => (
            <li key={c.text} className="flex items-center gap-3 text-[14px] text-body">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent-wash text-accent-deep">
                <c.icon className="size-4" />
              </span>
              {c.text}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] text-muted">{t("It cannot see your password or passkeys. Disconnect any time in Connected apps.")}</p>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-wash p-3">
          <Avatar name={who.name} size={32} />
          <div className="min-w-0 flex-1 text-[13px]">
            <div className="truncate font-medium text-ink">{who.name}</div>
            {who.email && <div className="truncate text-faint">{who.email}</div>}
          </div>
          <button
            onClick={async () => {
              await signOut();
              router.push(`/login${window.location.search}`);
            }}
            className="text-[12px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            {t("Not you?")}
          </button>
        </div>
        {problem && <p className="mt-3 rounded-2xl bg-red-bg px-4 py-2.5 text-[13px] text-red">{problem}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button variant="outline" size="lg" loading={busy === "deny"} disabled={busy !== null} onClick={() => decide(false)}>
            <X /> {t("Deny")}
          </Button>
          <Button variant="accent" size="lg" loading={busy === "allow"} disabled={busy !== null} onClick={() => decide(true)}>
            <Check /> {t("Allow")}
          </Button>
        </div>
      </motion.div>
    </main>
  );
}

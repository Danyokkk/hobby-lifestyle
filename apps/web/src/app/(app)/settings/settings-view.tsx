"use client";
import { usePwa } from "@/components/pwa";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing, Clock, Download, Fingerprint, GraduationCap, Shield, User } from "lucide-react";
import type { NotifyKind, NotifyPrefs } from "@hobby/db";
import { authClient } from "@/lib/auth-client";
import { updateNotifyPrefsAction, updateProfileAction } from "@/app/actions";
import { useLocale } from "@/lib/i18n-client";
import { rememberLang } from "@/lib/visitor-lang";
import { PageHeader } from "@/components/app/page";
import { useTheme } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { Input, Segmented, Switch } from "@/components/ui/primitives";
import { startTour } from "@/components/tour/bus";
import { goToHash, onHash } from "@/lib/hash";
import { cn, DAY_NAMES, shownEmail } from "@/lib/utils";
import { DeleteAccount, SignInSafety } from "./account";
import { useSave } from "@/lib/use-save";

type Slot = { day: number; start: string; end: string };
const PARTS = [
  { key: "morning", label: "Morning", start: "07:00", end: "09:00" },
  { key: "midday", label: "Midday", start: "12:00", end: "14:00" },
  { key: "evening", label: "Evening", start: "18:30", end: "21:00" },
] as const;
const LENGTHS = [15, 20, 30, 45, 60];

/** Five short pages instead of one long one. The address keeps the open one (#time), so links and the coach can point at it. */
const GROUPS = [
  { id: "you", label: "You", icon: User },
  { id: "time", label: "Time", icon: Clock },
  { id: "notifications", label: "Reminders", icon: BellRing },
  { id: "privacy", label: "Privacy", icon: Shield },
  { id: "signin", label: "Sign-in", icon: Fingerprint },
] as const;
type Group = (typeof GROUPS)[number]["id"];

function useGroup(): Group {
  const hash = React.useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => "");
  return GROUPS.find((g) => g.id === hash)?.id ?? "you";
}

function Section({ title, hint, children, guide }: { title: string; hint?: string; children: React.ReactNode; guide?: string }) {
  return (
    <section data-guide={guide} className="border-t border-line py-7 first:border-t-0 first:pt-0 last:pb-0">
      <h2 className="text-[18px] font-semibold tracking-[-0.02em]">{title}</h2>
      {hint && <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-muted">{hint}</p>}
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

/** A setting that is on or off: what it does on the left, the switch on the right. */
function Choice({ title, text, children }: { title: string; text: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="text-[15px] font-medium text-ink">{title}</div>
        <div className="mt-0.5 max-w-xl text-[14px] leading-relaxed text-muted">{text}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

type SignIn = { id: string; kind: string; method: string; device: string | null; ip: string | null; at: string };

export function SettingsView({
  user,
  profile,
  signIns,
  ways,
}: {
  user: { name: string; email: string; isDemo: boolean };
  profile: { freeSlots: Slot[]; sessionMinutes: number; assistantLearning: boolean; showOnLeaderboard: boolean; lang: string; timezone: string; notifyPrefs: NotifyPrefs };
  signIns: SignIn[];
  ways: { password: boolean; google: boolean };
}) {
  const t = useT();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  const [name, setName] = React.useState(user.name);
  const [learning, setLearning] = React.useState(profile.assistantLearning);
  const [board, setBoard] = React.useState(profile.showOnLeaderboard);
  const [lang, setLang] = React.useState(profile.lang === "ru" ? "ru" : "en");
  const [free, setFree] = React.useState<Set<string>>(() => {
    const s = new Set<string>();
    for (const slot of profile.freeSlots) {
      // Map any saved slot to the nearest part of the day by its start time.
      const [hh, mm] = slot.start.split(":").map(Number);
      const mins = (hh ?? 0) * 60 + (mm ?? 0);
      const part = mins < 11 * 60 ? "morning" : mins < 17 * 60 ? "midday" : "evening";
      s.add(`${slot.day}:${part}`);
    }
    return s;
  });
  const [savingFree, setSavingFree] = React.useState(false);

  const group = useGroup();
  const save = useSave();
  const [minutes, setMinutes] = React.useState(profile.sessionMinutes);

  return (
    <div>
      <PageHeader title={t("Settings")} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-5 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label={t("Settings")} className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
          {GROUPS.map((g) => (
            <a key={g.id} href={`#${g.id}`} onClick={(e) => { e.preventDefault(); goToHash(g.id); }} aria-current={group === g.id ? "page" : undefined} className={cn("flex h-11 shrink-0 items-center gap-2.5 rounded-full px-4 text-[15px] font-medium transition-colors", group === g.id ? "bg-wash text-ink" : "text-muted hover:text-ink")}>
              <g.icon className="size-[18px]" aria-hidden /> {t(g.label)}
            </a>
          ))}
        </nav>

        <div className="panel min-w-0 p-5 sm:p-8">
          {group === "you" && (
            <>
              <Section title={t("Your name")} hint={t("Your coach calls you by your first name.")}>
                <form
                  className="flex max-w-md gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!name.trim() || name === user.name) return;
                    await authClient.updateUser({ name: name.trim() });
                    toast(t("Name saved"));
                    router.refresh();
                  }}
                >
                  <Input id="name" aria-label={t("Name")} value={name} onChange={(e) => setName(e.target.value)} />
                  <Button type="submit" className="h-11" variant="soft" disabled={!name.trim() || name === user.name}>
                    {t("Save")}
                  </Button>
                </form>
                <p className="mt-2 text-[14px] text-muted">{shownEmail(user.email) || (user.isDemo ? t("Demo account") : t("You sign in with a passkey."))}</p>
              </Section>
              <Section guide="settings-language" title={t("Language")}>
                <Segmented
                  value={lang}
                  layoutId="lang"
                  onChange={async (v) => {
                    setLang(v);
                    if (!(await save(() => updateProfileAction({ lang: v }), () => setLang(lang)))) return;
                    rememberLang(v === "ru" ? "ru" : "en"); // the home and sign-in pages too, after signing out
                    toast(v === "ru" ? "Приложение и тренер теперь на русском" : "The app and your coach are now in English");
                  }}
                  options={[
                    { value: "en", label: "English" },
                    { value: "ru", label: "Русский" },
                  ]}
                />
              </Section>
              <Section title={t("Theme")}>
                <Segmented
                  value={dark ? "dark" : "light"}
                  layoutId="theme"
                  onChange={(v) => (v === "dark") !== dark && toggle()}
                  options={[
                    { value: "light", label: t("Light") },
                    { value: "dark", label: t("Dark") },
                  ]}
                />
              </Section>
              <Section title={t("New here?")} hint={t("A short walk through the four places of the app.")}>
                <Button variant="outline" onClick={() => startTour("app")}>
                  <GraduationCap /> {t("Show me around")}
                </Button>
              </Section>
            </>
          )}

          {group === "time" && (
            <>
              <Section guide="settings-free-time" title={t("When are you free?")} hint={t("New plans go here, and sessions you miss move here.")}>
        <div>
          <div className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] items-center gap-1 sm:grid-cols-[72px_repeat(7,minmax(0,1fr))] sm:gap-1.5">
            <div />
            {DAY_NAMES.map((d) => (
              <div key={d} className="text-center text-[11px] text-muted sm:text-[12px]">
                {t(d)}
              </div>
            ))}
            {PARTS.map((p) => (
              <React.Fragment key={p.key}>
                <div className="pr-1 text-[12px] text-body sm:text-[13px]">{t(p.label)}</div>
                {DAY_NAMES.map((_, d) => {
                  const k = `${d}:${p.key}`;
                  const on = free.has(k);
                  return (
                    <button
                      key={k}
                      onClick={() => setFree((s) => { const n = new Set(s); if (on) n.delete(k); else n.add(k); return n; })}
                      className={cn("h-10 rounded-lg border transition-colors sm:h-9 sm:rounded-xl", on ? "border-accent bg-accent" : "border-line bg-surface-2 hover:border-line-strong")}
                      aria-pressed={on}
                      aria-label={`${t(DAY_NAMES[d]!)} ${t(p.label)}`}
                    />
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
        <Button
          className="mt-3"
          variant="soft"
          size="sm"
          loading={savingFree}
          onClick={async () => {
            setSavingFree(true);
            const slots = [...free].map((k) => {
              const [d, part] = k.split(":");
              const p = PARTS.find((x) => x.key === part)!;
              return { day: Number(d), start: p.start, end: p.end };
            });
            if (await save(() => updateProfileAction({ freeSlots: slots }))) toast(t("Free time saved"));
            setSavingFree(false);
          }}
        >
          {t("Save free time")}</Button>
              </Section>
              <Section title={t("How long is a usual session?")}>
                <Segmented
                  value={String(minutes)}
                  layoutId="minutes"
                  className="max-w-full overflow-x-auto no-scrollbar"
                  onChange={async (v) => {
                    setMinutes(Number(v));
                    await updateProfileAction({ sessionMinutes: Number(v) }).then(() => toast(t("Saved")), () => toast.error(t("Could not save. Try again.")));
                  }}
                  options={[...new Set([...LENGTHS, minutes])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n} ${t("min")}` }))}
                />
              </Section>
            </>
          )}

          {group === "notifications" && (
            <>
              <Section guide="settings-app" title={t("On this device")}>
                <AppAndReminders />
              </Section>
              <Section guide="settings-notifications" title={t("What reaches you")} hint={t("Sign-ins from a new device are always shown.")}>
                <NotifyChoices initial={profile.notifyPrefs} />
              </Section>
            </>
          )}

          {group === "privacy" && (
            <>
              <Section guide="settings-privacy" title={t("What you share")}>
                <Choice title={t("Help the coach learn")} text={t("Your chats are kept so the coach gets better for everyone; the Hobby Lifestyle team can review them. Personal details are never turned into shared knowledge. Off: chats stay private to you.")}>
                  <Switch
                    checked={learning}
                    label={t("Help the coach learn")}
                    onCheckedChange={async (v) => {
                      setLearning(v);
                      if (await save(() => updateProfileAction({ assistantLearning: v }), () => setLearning(!v))) toast(v ? t("Thank you. Your chats help the coach learn.") : t("Your chats are no longer used for learning."));
                    }}
                  />
                </Choice>
                <Choice title={t("Show me on the leaderboard")} text={t("Others see your first name and XP, nothing else.")}>
                  <Switch checked={board} label={t("Show me on the leaderboard")} onCheckedChange={(v) => { setBoard(v); void save(() => updateProfileAction({ showOnLeaderboard: v }), () => setBoard(!v)); }} />
                </Choice>
              </Section>
              <Section title={t("Your data")} hint={t("Everything you made here, in one file.")}>
                <Button variant="outline" asChild>
                  <a href="/api/export" download>
                    <Download /> {t("Download my data")}
                  </a>
                </Button>
              </Section>
              {/* A demo removes itself after 7 days. */}
              {!user.isDemo && (
                <Section title={t("Delete account")} hint={t("Removes your account and everything in it, for good.")}>
                  <DeleteAccount hasPassword={ways.password} hasGoogle={ways.google} />
                </Section>
              )}
            </>
          )}

          {group === "signin" && (
            <Section guide="settings-passkey" title={t("Sign in with one touch")} hint={t("Passkeys use Face ID, Touch ID or your phone: no password to remember.")}>
              <Button
                variant="outline"
                disabled={user.isDemo}
                onClick={async () => {
                  const r = await authClient.passkey.addPasskey({ name: navigator.platform || "This device" });
                  if (r?.error) toast.error(r.error.message ?? t("That did not work. Try again."));
                  else toast(t("Passkey added. Next time, sign in with one touch."));
                }}
              >
                <Fingerprint /> {t("Add a passkey")}
              </Button>
              {user.isDemo && <p className="mt-3 text-[14px] text-muted">{t("A demo account has no sign-in of its own.")}</p>}
              {!user.isDemo && <SignInSafety hasPassword={ways.password} />}
              <RecentSignIns rows={signIns} />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function AppAndReminders() {
  const t = useT();
  const pwa = usePwa();
  const onReminders = async (on: boolean) => {
    if (!on) return void pwa.disablePush();
    const problem = await pwa.enablePush();
    if (!problem) toast(t("Reminders are on. A test notification is on its way."));
    else if (problem === "ios-install") toast(t("On iPhone, add the app to your Home Screen first, then turn reminders on there."));
    else if (problem === "denied") toast.error(t("Notifications are blocked for this site. Allow them in the browser settings."));
    else toast.error(t("This browser cannot show reminders."));
  };
  return (
    <div>
      <Choice
        title={t("Remind me before a session")}
        text={pwa.push === "denied" ? t("Notifications are blocked for this site. Allow them in the browser settings.") : t("15 minutes before each session, and one evening nudge when your days in a row are about to break.")}
      >
        <Switch guide="settings-reminders" checked={pwa.push === "on"} disabled={pwa.busy || pwa.push === "denied"} onCheckedChange={(v) => void onReminders(v)} label={t("Remind me before a session")} />
      </Choice>
      <div data-guide={pwa.canInstall ? undefined : "settings-install"} className="border-t border-line pt-4">
        <Choice
          title={t("Install the app")}
          text={
            pwa.installed
              ? t("Installed. Open it from your Home Screen or Dock.")
              : pwa.ios
                ? t("On iPhone: tap Share, then Add to Home Screen.")
                : pwa.canInstall
                  ? t("Opens in its own window, works offline, starts faster.")
                  : t("Use your browser menu: Install app, or Add to Home Screen.")
          }
        >
          {!pwa.installed && pwa.canInstall && (
            <Button variant="soft" data-guide="settings-install" onClick={() => void pwa.install()}>
              <Download /> {t("Install")}
            </Button>
          )}
        </Choice>
      </div>
    </div>
  );
}

const METHOD_NAMES: Record<string, string> = { google: "Google", email: "Email and password", passkey: "Passkey", demo: "Demo" };

/** Their last sign-ins: a way to spot one that was not them. */
function RecentSignIns({ rows }: { rows: SignIn[] }) {
  const t = useT();
  const locale = useLocale();
  if (!rows.length) return null;
  return (
    <div className="mt-5">
      <h3 className="text-[14px] font-semibold text-ink">{t("Recent sign-ins")}</h3>
      <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-[14px]">
            <span className="text-ink">
              {r.device ?? t("Unknown device")}, {t(METHOD_NAMES[r.method] ?? r.method)}
              {r.kind === "sign_up" && <span className="text-muted">, {t("account created")}</span>}
            </span>
            <span className="text-[13px] tabular-nums text-muted">
              {new Date(r.at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              {r.ip && r.ip !== "local" ? `, ${r.ip}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const KINDS: { kind: NotifyKind; label: string; hint: string; app: boolean }[] = [
  { kind: "security", label: "Security", hint: "A sign-in from a new device or network.", app: true },
  { kind: "achievement", label: "Achievements", hint: "A new level, a finished week, days in a row.", app: true },
  { kind: "coach", label: "Coach", hint: "When your coach moves missed sessions for you.", app: true },
  { kind: "announcement", label: "News from the team", hint: "New features and important changes.", app: true },
  { kind: "reminder", label: "Session reminders", hint: "15 minutes before each session, and an evening nudge.", app: false },
];

function NotifyChoices({ initial }: { initial: NotifyPrefs }) {
  const t = useT();
  const [prefs, setPrefs] = React.useState<NotifyPrefs>(initial);
  const on = (k: NotifyKind, c: "app" | "push") => (k === "security" && c === "app") || prefs[k]?.[c] !== false;
  const set = async (k: NotifyKind, c: "app" | "push", v: boolean) => {
    const next = { ...prefs, [k]: { ...prefs[k], [c]: v } };
    setPrefs(next);
    try {
      await updateNotifyPrefsAction(next);
    } catch {
      toast.error(t("Could not save. Try again."));
      setPrefs(prefs);
    }
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-2 border-b border-line bg-surface-2 px-4 py-2 text-[13px] font-medium text-muted">
        <span>{t("Kind")}</span>
        <span className="text-center">{t("In app")}</span>
        <span className="text-center">{t("Push")}</span>
      </div>
      {KINDS.map((k) => (
        <div key={k.kind} className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-2 border-b border-line px-4 py-3 last:border-b-0">
          <span className="min-w-0">
            <span className="block font-medium text-ink">{t(k.label)}</span>
            <span className="block text-[13px] text-muted">{t(k.hint)}</span>
          </span>
          <span className="grid place-items-center">
            {k.app ? (
              <Switch checked={on(k.kind, "app")} disabled={k.kind === "security"} label={`${t(k.label)}: ${t("In app")}`} onCheckedChange={(v) => void set(k.kind, "app", v)} />
            ) : (
              <span className="text-muted" aria-hidden>
                –
              </span>
            )}
          </span>
          <span className="grid place-items-center">
            <Switch checked={on(k.kind, "push")} label={`${t(k.label)}: ${t("Push")}`} onCheckedChange={(v) => void set(k.kind, "push", v)} />
          </span>
        </div>
      ))}
    </div>
  );
}

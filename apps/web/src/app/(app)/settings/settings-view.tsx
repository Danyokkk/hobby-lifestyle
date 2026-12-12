"use client";
import { usePwa } from "@/components/pwa";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Download, Fingerprint, GraduationCap, Moon, Sun } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { updateProfileAction } from "@/app/actions";
import { PageHeader, useTheme } from "@/components/shell/shell";
import { Button } from "@/components/ui/button";
import { Input, Label, Segmented, Switch } from "@/components/ui/primitives";
import { startTour } from "@/components/tour/bus";
import { cn, DAY_NAMES, shownEmail } from "@/lib/utils";

type Slot = { day: number; start: string; end: string };
const PARTS = [
  { key: "morning", label: "Morning", start: "07:00", end: "09:00" },
  { key: "midday", label: "Midday", start: "12:00", end: "14:00" },
  { key: "evening", label: "Evening", start: "18:30", end: "21:00" },
] as const;

function Section({ title, hint, children, guide }: { title: string; hint?: string; children: React.ReactNode; guide?: string }) {
  return (
    <motion.section data-guide={guide} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-line py-8 first:border-t-0 first:pt-0 xl:grid-cols-[280px_minmax(0,1fr)]">
      <div>
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {hint && <p className="mt-1 text-[14px] text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </motion.section>
  );
}

export function SettingsView({
  user,
  profile,
}: {
  user: { name: string; email: string; isDemo: boolean };
  profile: { freeSlots: Slot[]; sessionMinutes: number; assistantLearning: boolean; showOnLeaderboard: boolean; lang: string; timezone: string };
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

  return (
    <div className="max-w-5xl">
      <PageHeader eyebrow={t("Settings")} title={t("Settings")} />

      <Section title={t("Profile")} hint={t("How you appear on the leaderboard and in the assistant.")}>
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
          <div className="flex-1">
            <Label htmlFor="name">{t("Name")}</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit" className="self-end" variant="soft" disabled={!name.trim() || name === user.name}>
            {t("Save")}</Button>
        </form>
        <p className="mt-2 text-[13px] text-faint">{shownEmail(user.email) || t("You sign in with a passkey.")}</p>
      </Section>

      <Section guide="settings-free-time" title={t("Free time")} hint={t("New plans and the assistant use these times. Your time zone: detected automatically.")}>
        <div className="overflow-x-auto">
          <div className="grid min-w-[440px] grid-cols-[72px_repeat(7,minmax(0,1fr))] gap-1.5">
            <div />
            {DAY_NAMES.map((d) => (
              <div key={d} className="text-center text-[12px] text-muted">
                {t(d)}
              </div>
            ))}
            {PARTS.map((p) => (
              <React.Fragment key={p.key}>
                <div className="text-[13px] text-body">{t(p.label)}</div>
                {DAY_NAMES.map((_, d) => {
                  const k = `${d}:${p.key}`;
                  const on = free.has(k);
                  return (
                    <button
                      key={k}
                      onClick={() => setFree((s) => { const n = new Set(s); if (on) n.delete(k); else n.add(k); return n; })}
                      className={cn("h-9 rounded-xl border transition-colors", on ? "border-accent bg-accent" : "border-line bg-surface-2 hover:border-line-strong")}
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
            await updateProfileAction({ freeSlots: slots });
            setSavingFree(false);
            toast(t("Free time saved"));
          }}
        >
          {t("Save free time")}</Button>
      </Section>

      <Section guide="settings-language" title={t("Look and language")}>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={toggle}>
            {dark ? <Sun /> : <Moon />} {dark ? t("Light theme") : t("Dark theme")}
          </Button>
          <Segmented
            value={lang}
            layoutId="lang"
            onChange={async (v) => {
              setLang(v);
              await updateProfileAction({ lang: v });
              toast(v === "ru" ? "Интерфейс и ассистент теперь на русском" : "The app and the assistant are now in English");
            }}
            options={[
              { value: "en", label: "English" },
              { value: "ru", label: "Русский" },
            ]}
          />
        </div>
      </Section>

      <Section guide="settings-privacy" title={t("Privacy")} hint={t("You are in control of what is shared.")}>
        <div className="space-y-4">
          <label className="flex items-start justify-between gap-6 rounded-2xl border border-line p-4">
            <span>
              <span className="block font-medium text-ink">{t("Help the assistant learn")}</span>
              <span className="mt-0.5 block text-[14px] text-muted">
                {t("Your chats are kept so the assistant improves for everyone; the Hobby Lifestyle team can review them. Personal details are never turned into shared knowledge. Off: chats stay private to you.")}</span>
            </span>
            <Switch
              checked={learning}
              label={t("Help the assistant learn")}
              onCheckedChange={async (v) => {
                setLearning(v);
                await updateProfileAction({ assistantLearning: v });
                toast(v ? "Thanks! Your chats help the assistant learn." : "Your chats are no longer used for learning.");
              }}
            />
          </label>
          <label className="flex items-start justify-between gap-6 rounded-2xl border border-line p-4">
            <span>
              <span className="block font-medium text-ink">{t("Show me on the leaderboard")}</span>
              <span className="mt-0.5 block text-[14px] text-muted">{t("Others see your name and XP, nothing else.")}</span>
            </span>
            <Switch checked={board} label={t("Show me on the leaderboard")} onCheckedChange={async (v) => { setBoard(v); await updateProfileAction({ showOnLeaderboard: v }); }} />
          </label>
          <Button variant="outline" asChild>
            <a href="/api/export" download>
              <Download /> {t("Download my data")}</a>
          </Button>
        </div>
      </Section>

      <Section guide="settings-passkey" title={t("Sign-in")} hint={t("Passkeys use Face ID, Touch ID or your phone: no password to remember.")}>
        <Button
          variant="outline"
          disabled={user.isDemo}
          onClick={async () => {
            const r = await authClient.passkey.addPasskey({ name: navigator.platform || "This device" });
            if (r?.error) toast.error(r.error.message ?? "Could not add a passkey.");
            else toast(t("Passkey added. Next time, sign in with one touch."));
          }}
        >
          <Fingerprint /> {t("Add a passkey")}</Button>
      </Section>

      <Section guide="settings-app" title={t("App and reminders")} hint={t("Install Hobby Lifestyle on your phone or computer, and get a nudge 15 minutes before each lesson.")}>
        <AppAndReminders />
      </Section>

      <Section title={t("Live tutorials")} hint={t("Replay the guided tours any time, or ask the assistant to show you something.")}>
        <div className="flex flex-wrap gap-2">
          {[
            ["app", "The app in 60 seconds"],
            ["calendar", "Calendar"],
            ["habits", "Habits"],
            ["connections", "Connections"],
          ].map(([k, l]) => (
            <Button key={k} variant="soft" size="sm" onClick={() => startTour(k!)}>
              <GraduationCap /> {t(l!)}
            </Button>
          ))}
        </div>
      </Section>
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
    <div className="grid gap-3">
      <div data-guide={pwa.canInstall ? undefined : "settings-install"} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
        <div className="min-w-0">
          <div className="font-medium text-ink">{t("Install the app")}</div>
          <div className="text-[13px] text-muted">
            {pwa.installed
              ? t("Installed. Open it from your Home Screen or Dock.")
              : pwa.ios
                ? t("On iPhone: tap Share, then Add to Home Screen.")
                : pwa.canInstall
                  ? t("Opens in its own window, works offline, starts faster.")
                  : t("Use your browser menu: Install app, or Add to Home Screen.")}
          </div>
        </div>
        {!pwa.installed && pwa.canInstall && (
          <Button variant="soft" data-guide="settings-install" onClick={() => void pwa.install()}>
            <Download /> {t("Install")}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
        <div className="min-w-0">
          <div className="font-medium text-ink">{t("Lesson reminders on this device")}</div>
          <div className="text-[13px] text-muted">
            {pwa.push === "denied"
              ? t("Notifications are blocked for this site. Allow them in the browser settings.")
              : t("15 minutes before each lesson, and one evening nudge if your streak is about to break.")}
          </div>
        </div>
        <Switch guide="settings-reminders" checked={pwa.push === "on"} disabled={pwa.busy || pwa.push === "denied"} onCheckedChange={(v) => void onReminders(v)} label={t("Lesson reminders on this device")} />
      </div>
    </div>
  );
}

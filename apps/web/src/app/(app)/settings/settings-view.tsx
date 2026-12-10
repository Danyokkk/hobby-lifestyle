"use client";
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
import { cn, DAY_NAMES } from "@/lib/utils";

type Slot = { day: number; start: string; end: string };
const PARTS = [
  { key: "morning", label: "Morning", start: "07:00", end: "09:00" },
  { key: "midday", label: "Midday", start: "12:00", end: "14:00" },
  { key: "evening", label: "Evening", start: "18:30", end: "21:00" },
] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 border-t border-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div>
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {hint && <p className="mt-1 text-[14px] text-muted">{hint}</p>}
      </div>
      <div>{children}</div>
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
  const router = useRouter();
  const { dark, toggle } = useTheme();
  const [name, setName] = React.useState(user.name);
  const [learning, setLearning] = React.useState(profile.assistantLearning);
  const [board, setBoard] = React.useState(profile.showOnLeaderboard);
  const [lang, setLang] = React.useState(profile.lang === "ru" ? "ru" : "en");
  const [free, setFree] = React.useState<Set<string>>(() => {
    const s = new Set<string>();
    for (const slot of profile.freeSlots) {
      const p = PARTS.find((x) => x.start === slot.start);
      if (p) s.add(`${slot.day}:${p.key}`);
    }
    return s;
  });
  const [savingFree, setSavingFree] = React.useState(false);

  return (
    <div className="max-w-5xl">
      <PageHeader eyebrow="Settings" title="Settings" />

      <Section title="Profile" hint="How you appear on the leaderboard and in the assistant.">
        <div className="flex max-w-md gap-2">
          <div className="flex-1">
            <Label htmlFor="name">Name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button
            className="self-end"
            variant="soft"
            disabled={!name.trim() || name === user.name}
            onClick={async () => {
              await authClient.updateUser({ name: name.trim() });
              toast("Name saved");
              router.refresh();
            }}
          >
            Save
          </Button>
        </div>
        <p className="mt-2 text-[13px] text-faint">{user.email}</p>
      </Section>

      <Section title="Free time" hint="New plans and the assistant use these times. Your time zone: detected automatically.">
        <div className="overflow-x-auto">
          <div className="grid min-w-[520px] grid-cols-[84px_repeat(7,1fr)] gap-1.5">
            <div />
            {DAY_NAMES.map((d) => (
              <div key={d} className="text-center text-[12px] text-muted">
                {d}
              </div>
            ))}
            {PARTS.map((p) => (
              <React.Fragment key={p.key}>
                <div className="text-[13px] text-body">{p.label}</div>
                {DAY_NAMES.map((_, d) => {
                  const k = `${d}:${p.key}`;
                  const on = free.has(k);
                  return (
                    <button
                      key={k}
                      onClick={() => setFree((s) => { const n = new Set(s); if (on) n.delete(k); else n.add(k); return n; })}
                      className={cn("h-9 rounded-xl border transition-colors", on ? "border-accent bg-accent" : "border-line bg-surface-2 hover:border-line-strong")}
                      aria-label={`${DAY_NAMES[d]} ${p.label}`}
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
            toast("Free time saved");
          }}
        >
          Save free time
        </Button>
      </Section>

      <Section title="Look and language">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={toggle}>
            {dark ? <Sun /> : <Moon />} {dark ? "Light theme" : "Dark theme"}
          </Button>
          <Segmented
            value={lang}
            layoutId="lang"
            onChange={async (v) => {
              setLang(v);
              await updateProfileAction({ lang: v });
              toast(v === "ru" ? "Ассистент будет отвечать по-русски" : "The assistant answers in English");
            }}
            options={[
              { value: "en", label: "English" },
              { value: "ru", label: "Русский" },
            ]}
          />
        </div>
      </Section>

      <Section title="Privacy" hint="You are in control of what is shared.">
        <div className="space-y-4">
          <label className="flex items-start justify-between gap-6 rounded-2xl border border-line p-4">
            <span>
              <span className="block font-medium text-ink">Help the assistant learn</span>
              <span className="mt-0.5 block text-[14px] text-muted">
                Your chats are kept so the assistant improves for everyone; the Hobby Lifestyle team can review them. Personal details are never turned into shared knowledge. Off: chats stay private to you.
              </span>
            </span>
            <Switch
              checked={learning}
              label="Help the assistant learn"
              onCheckedChange={async (v) => {
                setLearning(v);
                await updateProfileAction({ assistantLearning: v });
                toast(v ? "Thanks! Your chats help the assistant learn." : "Your chats are no longer used for learning.");
              }}
            />
          </label>
          <label className="flex items-start justify-between gap-6 rounded-2xl border border-line p-4">
            <span>
              <span className="block font-medium text-ink">Show me on the leaderboard</span>
              <span className="mt-0.5 block text-[14px] text-muted">Others see your name and XP, nothing else.</span>
            </span>
            <Switch checked={board} label="Show me on the leaderboard" onCheckedChange={async (v) => { setBoard(v); await updateProfileAction({ showOnLeaderboard: v }); }} />
          </label>
          <Button variant="outline" asChild>
            <a href="/api/export" download>
              <Download /> Download my data
            </a>
          </Button>
        </div>
      </Section>

      <Section title="Sign-in" hint="Passkeys use Face ID, Touch ID or your phone: no password to remember.">
        <Button
          variant="outline"
          disabled={user.isDemo}
          onClick={async () => {
            const r = await authClient.passkey.addPasskey({ name: navigator.platform || "This device" });
            if (r?.error) toast.error(r.error.message ?? "Could not add a passkey.");
            else toast("Passkey added. Next time, sign in with one touch.");
          }}
        >
          <Fingerprint /> Add a passkey
        </Button>
      </Section>

      <Section title="Live tutorials" hint="Replay the guided tours any time, or ask the assistant to show you something.">
        <div className="flex flex-wrap gap-2">
          {[
            ["app", "The app in 60 seconds"],
            ["calendar", "Calendar"],
            ["habits", "Habits"],
            ["connections", "Connections"],
          ].map(([k, l]) => (
            <Button key={k} variant="soft" size="sm" onClick={() => startTour(k!)}>
              <GraduationCap /> {l}
            </Button>
          ))}
        </div>
      </Section>
    </div>
  );
}

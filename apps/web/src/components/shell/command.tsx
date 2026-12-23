"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command, defaultFilter } from "cmdk";
import { Dialog as D } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { AudioLines, CalendarRange, GraduationCap, Keyboard, Moon, Play, Plus, Repeat, Search, Sparkles, Timer } from "lucide-react";
import { MENU, PLACES } from "./nav";
import { useTheme } from "./theme";
import { openAssistant } from "@/components/assistant/bus";
import { startTour } from "@/components/tour/bus";

/** Habits live inside Progress, but people look for them by name. */
const HABITS = { href: "/habits", label: "Small habits", icon: Repeat };

/** "Ask the assistant" always shows, but below any page or action that matches: Enter on "habits" opens Habits. */
const ASK = "__ask_assistant__";
const rank = (value: string, search: string, keywords?: string[]) => (value === ASK ? 0.0001 : defaultFilter(value, search, keywords));

export function CommandPalette({ open, onOpenChange, onShortcuts }: { open: boolean; onOpenChange: (v: boolean) => void; onShortcuts?: () => void }) {
  const t = useT();
  const router = useRouter();
  const { toggle } = useTheme();
  const [query, setQuery] = React.useState("");
  const run = (fn: () => void) => {
    onOpenChange(false);
    setQuery("");
    setTimeout(fn, 50);
  };
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[90] bg-black/30 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </D.Overlay>
            <D.Content asChild forceMount>
              <motion.div
                className="fixed left-1/2 top-[14vh] z-[91] w-[min(620px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[24px] border border-line bg-surface shadow-[var(--shadow-float)]"
                initial={{ opacity: 0, scale: 0.97, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: -6 }}
                transition={{ duration: 0.2, ease: [0.22, 0.7, 0.2, 1] }}
              >
                <D.Title className="sr-only">{t("Search and commands")}</D.Title>
                <D.Description className="sr-only">{t("Jump anywhere or run a command")}</D.Description>
                <Command loop filter={rank} className="[&_[cmdk-group-heading]]:text-[13px] [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3">
                  <div className="flex items-center gap-3 border-b border-line px-5">
                    <Search className="size-[18px] text-faint" />
                    <Command.Input
                      value={query}
                      onValueChange={setQuery}
                      placeholder={t("Search, or ask your coach…")}
                      className="h-14 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint"
                    />
                  </div>
                  <Command.List className="max-h-[52vh] overflow-y-auto p-2">
                    <Command.Empty className="px-3 py-6 text-center text-[14px] text-muted">
                      {t("Press Enter to ask your coach.")}</Command.Empty>
                    <Command.Group heading={t("Practise")}>
                      <Item icon={<Play className="size-4" />} onSelect={() => run(() => router.push("/lesson/next"))}>
                        {t("Start my next session")}</Item>
                      <Item icon={<Timer className="size-4" />} onSelect={() => run(() => router.push("/lesson/next?quick=10"))}>
                        {t("10 minutes now")}</Item>
                      <Item icon={<CalendarRange className="size-4" />} onSelect={() => run(() => openAssistant(t("Plan my week")))}>
                        {t("Plan my week with the coach")}</Item>
                      <Item icon={<AudioLines className="size-4" />} onSelect={() => run(() => openAssistant(undefined, { talk: true }))}>
                        {t("Talk with your coach")}</Item>
                    </Command.Group>
                    <Command.Group heading={t("Go to")}>
                      {[...PLACES, HABITS, ...MENU].map((n) => (
                        <Item key={n.href} icon={<n.icon className="size-4" />} onSelect={() => run(() => router.push(n.href))}>
                          {t(n.label)}
                        </Item>
                      ))}
                    </Command.Group>
                    <Command.Group heading={t("Actions")}>
                      <Item icon={<Plus className="size-4" />} onSelect={() => run(() => router.push("/new"))}>
                        {t("New goal")}</Item>
                      <Item icon={<Sparkles className="size-4" />} onSelect={() => run(() => openAssistant())}>
                        {t("Open the coach")}</Item>
                      <Item icon={<GraduationCap className="size-4" />} onSelect={() => run(() => startTour("app"))}>
                        {t("Show me around")}</Item>
                      <Item icon={<Moon className="size-4" />} onSelect={() => run(toggle)}>
                        {t("Toggle dark theme")}</Item>
                      {onShortcuts && (
                        <Item icon={<Keyboard className="size-4" />} onSelect={() => run(onShortcuts)}>
                          {t("Keyboard shortcuts")}</Item>
                      )}
                    </Command.Group>
                    {query.trim().length > 2 && (
                      <Command.Group heading={t("Coach")}>
                        <Item value={ASK} icon={<Sparkles className="size-4 text-accent" />} onSelect={() => run(() => openAssistant(query))}>
                          <span className="min-w-0 truncate">{t("Ask: “")}{query}”</span>
                        </Item>
                      </Command.Group>
                    )}
                  </Command.List>
                </Command>
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}

function Item({ children, icon, onSelect, value }: { children: React.ReactNode; icon: React.ReactNode; onSelect: () => void; value?: string }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-[14px] text-body data-[selected=true]:bg-wash data-[selected=true]:text-ink"
    >
      <span className="grid size-7 place-items-center rounded-lg border border-line bg-surface">{icon}</span>
      {children}
    </Command.Item>
  );
}

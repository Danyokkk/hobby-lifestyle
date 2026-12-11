"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Popover as P } from "radix-ui";
import { Bell, BellRing, CalendarClock, CalendarX2, Flame, ListChecks, Sparkles, Target } from "lucide-react";
import type { Notice } from "@/server/notifications";
import { usePwa } from "@/components/pwa";
import { plural } from "@/lib/i18n";
import { useLang, useLocale, useT } from "@/lib/i18n-client";
import { useClientValue } from "@/lib/hooks";
import { ease } from "@/lib/motion";
import { cn, parseIso } from "@/lib/utils";

const SEEN = "hl.notices.seen";

/* One shared store for every bell on the page (sidebar and phone bar): one request, one "read" state. */
const store = { items: null as Notice[] | null, inflight: null as Promise<void> | null, listeners: new Set<() => void>() };
const emit = () => store.listeners.forEach((l) => l());
function subscribe(l: () => void) {
  store.listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    store.listeners.delete(l);
    window.removeEventListener("storage", l);
  };
}
function refresh() {
  store.inflight ??= fetch("/api/notifications")
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { items?: Notice[] } | null) => {
      if (j?.items) store.items = j.items;
    })
    .catch(() => {})
    .finally(() => {
      store.inflight = null;
      emit();
    });
  return store.inflight;
}
function markSeen() {
  localStorage.setItem(SEEN, String(Date.now()));
  emit();
}

/** The bell: what needs you now (today's lesson, a streak at risk, habits, deadlines) and recent rewards. */
export function NotificationBell({
  className,
  side = "bottom",
  align = "end",
}: {
  className?: string;
  side?: "bottom" | "right";
  align?: "start" | "end";
}) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const items = React.useSyncExternalStore(subscribe, () => store.items, () => null);
  const seen = React.useSyncExternalStore(subscribe, () => Number(localStorage.getItem(SEEN) ?? 0), () => 0);
  // Fresh after every page change (a finished lesson or a ticked habit changes the list).
  React.useEffect(() => {
    void refresh();
  }, [pathname]);

  const unread = (items ?? []).filter((n) => Date.parse(n.at) > seen).length;

  return (
    <P.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) void refresh();
        else markSeen();
      }}
    >
      <P.Trigger asChild>
        <button
          className={cn("relative grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink", open && "bg-wash text-ink", className)}
          aria-label={unread ? t("Notifications: {n} new", { n: unread }) : t("Notifications")}
          data-tour="notifications"
        >
          <motion.span
            key={unread}
            className="grid place-items-center"
            animate={unread ? { rotate: [0, -16, 13, -9, 6, -3, 0] } : { rotate: 0 }}
            transition={{ duration: 0.9, ease: "easeInOut", delay: 0.4 }}
            style={{ transformOrigin: "50% 10%" }}
          >
            <Bell className="size-[18px]" />
          </motion.span>
          <AnimatePresence>
            {unread > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                transition={{ type: "spring", stiffness: 520, damping: 22 }}
                className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-surface"
              >
                {unread > 9 ? "9+" : unread}
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content
          side={side}
          align={align}
          sideOffset={10}
          collisionPadding={12}
          className="z-[70] w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-[22px] border border-line bg-surface shadow-[var(--shadow-float)] outline-none"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[15px] font-semibold text-ink">{t("Notifications")}</span>
            {unread > 0 && (
              <button onClick={markSeen} className="text-[13px] text-muted transition hover:text-ink">
                {t("Mark all read")}
              </button>
            )}
          </div>
          <div className="max-h-[min(70vh,520px)] overflow-y-auto p-1.5">
            {items === null ? (
              <div className="space-y-2 p-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-2xl bg-wash" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center text-[14px] text-muted">{t("All clear. Nothing needs you right now.")}</div>
            ) : (
              items.map((n, i) => <Row key={n.id} n={n} fresh={Date.parse(n.at) > seen} i={i} onGo={() => setOpen(false)} />)
            )}
          </div>
          <PushOffer />
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

function Row({ n, fresh, i, onGo }: { n: Notice; fresh: boolean; i: number; onGo: () => void }) {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const nowMin = useClientValue(() => Math.floor(Date.now() / 60_000), 0); // minute steps: a stable snapshot
  const ago = (iso: string) => {
    const min = Math.round(Date.parse(iso) / 60_000) - nowMin;
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    if (Math.abs(min) < 60) return rtf.format(min, "minute");
    if (Math.abs(min) < 60 * 24) return rtf.format(Math.round(min / 60), "hour");
    return rtf.format(Math.round(min / 1440), "day");
  };
  const day = (iso: string) => parseIso(iso).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  let icon: React.ReactNode;
  let title: string;
  let body: string;
  let tone = "bg-wash text-ink";
  switch (n.kind) {
    case "session":
      icon = <CalendarClock className="size-[18px]" />;
      tone = "bg-accent-wash text-accent-deep";
      title = n.today ? t("{title} at {time}", { title: n.title, time: n.start }) : t("Next: {title}", { title: n.title });
      body = `${n.emoji} ${t(n.hobby)} · ${n.today ? t("Today") : day(n.date)}, ${n.start}`;
      break;
    case "streak":
      icon = <Flame className="size-[18px]" />;
      tone = "bg-accent-wash text-accent-deep";
      title = t("Keep your streak alive");
      body = t("Practise today to keep your {n}-day streak.", { n: n.days });
      break;
    case "habits":
      icon = <ListChecks className="size-[18px]" />;
      title = `${n.left} ${plural(n.left, lang, ["habit left today", "habits left today"], ["привычка на сегодня", "привычки на сегодня", "привычек на сегодня"])}`;
      body = t("A tick takes a second and keeps the streak going.");
      break;
    case "deadline":
      icon = <Target className="size-[18px]" />;
      tone = "bg-amber-bg text-amber";
      title = n.daysLeft === 0 ? t("Deadline today") : `${n.daysLeft} ${plural(n.daysLeft, lang, ["day left", "days left"], ["день остался", "дня осталось", "дней осталось"])}`;
      body = `${n.emoji} ${n.target}`;
      break;
    case "xp":
      icon = <Sparkles className="size-[18px]" />;
      tone = "bg-green-bg text-green";
      title = `+${n.points} XP · ${t(n.what === "session" ? "Session done" : n.what === "habit" ? "Habit ticked" : n.what === "skill" ? "Skill mastered" : n.what === "import" ? "Progress brought over" : "Reward")}`;
      body = `${n.label} · ${ago(n.at)}`;
      break;
    case "calendar":
      icon = <CalendarX2 className="size-[18px]" />;
      tone = "bg-red-bg text-red";
      title = t("Google Calendar needs you");
      body = t("Reconnect it so your sessions stay in sync.");
      break;
  }
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.035, duration: 0.28, ease }}>
      <Link href={n.href} onClick={onGo} className="group flex items-start gap-3 rounded-2xl p-2.5 transition hover:bg-wash">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium text-ink">{title}</span>
          <span className="block break-words text-[13px] leading-snug text-muted">{body}</span>
        </span>
        {fresh && <span className="mt-2 size-2 shrink-0 rounded-full bg-accent" aria-label={t("New")} />}
      </Link>
    </motion.div>
  );
}

/** A one-tap way to get the same reminders on the lock screen. */
function PushOffer() {
  const t = useT();
  const pwa = usePwa();
  const [note, setNote] = React.useState("");
  if (!note && (pwa.push === "on" || pwa.push === "unknown")) return null;
  const go = async () => {
    const problem = await pwa.enablePush();
    setNote(
      !problem
        ? t("Reminders are on. A test notification is on its way.")
        : problem === "ios-install"
          ? t("On iPhone, add the app to your Home Screen first, then turn reminders on there.")
          : problem === "denied"
            ? t("Notifications are blocked for this site. Allow them in the browser settings.")
            : t("This browser cannot show reminders."),
    );
  };
  return (
    <div className="border-t border-line px-4 py-3">
      {note ? (
        <p className="text-[13px] text-muted">{note}</p>
      ) : (
        <button onClick={() => void go()} disabled={pwa.busy || pwa.push === "denied"} className="flex w-full items-center gap-2.5 text-left text-[13px] font-medium text-accent-deep disabled:opacity-60">
          <BellRing className="size-4" />
          {pwa.push === "denied" ? t("Notifications are blocked for this site. Allow them in the browser settings.") : t("Remind me 15 minutes before each lesson")}
        </button>
      )}
    </div>
  );
}

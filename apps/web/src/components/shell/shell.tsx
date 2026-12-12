"use client";
import { useLang, useT } from "@/lib/i18n-client";
import { plural } from "@/lib/i18n";
import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { DropdownMenu as DM } from "radix-ui";
import { ChevronsLeft, LogOut, Moon, Plus, Settings, Shield, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { openAssistant } from "@/components/assistant/bus";
import { BRAND } from "@hobby/config";
import { signOut } from "@/lib/auth-client";
import { logSignOutAction } from "@/app/actions";
import { cn, shownEmail } from "@/lib/utils";
import { AnimatedIcon, FlameIcon } from "@/components/ui/animated-icon";
import { NotificationBell } from "./notifications";
import { Avatar, Kbd, Tip } from "@/components/ui/primitives";
import { NAV } from "./nav";
// Opened on demand (⌘K, ⌘/): loaded after the page is ready, not with it.
const CommandPalette = dynamic(() => import("./command").then((m) => m.CommandPalette), { ssr: false });
const ShortcutsSheet = dynamic(() => import("./shortcuts").then((m) => m.ShortcutsSheet), { ssr: false });
import { Logo } from "./logo";
import { useDark, useStoredFlag } from "@/lib/hooks";

/** The main tabs are fetched whole ahead of time, so switching between them shows the page at once. */
const PREFETCH = new Set(["/today", "/calendar", "/goals", "/habits", "/stats"]);
const prefetchFor = (href: string) => (PREFETCH.has(href) ? true : undefined);

export type ShellUser = {
  name: string;
  email: string;
  image: string | null;
  isDemo: boolean;
  isAdmin: boolean;
  color: string;
  level: number;
  progress: number;
  streak: number;
  streakToday: boolean;
};

export function useTheme() {
  const dark = useDark();
  const toggle = React.useCallback(() => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }, []);
  return { dark, toggle };
}

export function Shell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const t = useT();
  const lang = useLang();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useStoredFlag("sidebar", "collapsed");
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [keysOpen, setKeysOpen] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        setKeysOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    // Warm the palette's code while the browser is idle, so ⌘K still opens instantly.
    const warm = () => {
      void import("./command");
      void import("./shortcuts");
    };
    // Safari has no requestIdleCallback: a short timer instead.
    const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(warm, { timeout: 5000 }) : null;
    const timer = idle === null ? setTimeout(warm, 3000) : null;
    return () => {
      window.removeEventListener("keydown", onKey);
      if (idle !== null) window.cancelIdleCallback(idle);
      if (timer !== null) clearTimeout(timer);
    };
  }, []);

  const toggleCollapsed = () => setCollapsed(!collapsed);

  return (
    <div className="min-h-dvh bg-bg" style={{ ["--side-w" as string]: collapsed ? "76px" : "248px" }}>
      {/* Sidebar (desktop) */}
      <motion.aside
        className="fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface lg:flex"
        animate={{ width: collapsed ? 76 : 248 }}
        transition={{ type: "spring", stiffness: 380, damping: 36 }}
      >
        <div className={cn("flex h-16 items-center gap-2.5 px-5", collapsed && "justify-center px-0")}>
          <Link href="/today" className="flex items-center gap-2.5" aria-label={BRAND.name}>
            <Logo size={30} />
            {!collapsed && <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">{BRAND.name}</span>}
          </Link>
          {!collapsed && <NotificationBell className="ml-auto" side="right" align="start" />}
        </div>
        {collapsed && (
          <div className="flex justify-center pb-2">
            <NotificationBell side="right" align="start" />
          </div>
        )}

        <div className={cn("px-3 pb-2", collapsed && "px-2")}>
          <Link
            href="/new"
            data-tour="new-goal"
            className={cn(
              "group flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-on-ink transition hover:bg-ink/85",
              collapsed && "justify-center px-0",
            )}
          >
            <motion.span whileHover={{ rotate: 90 }} transition={{ type: "spring", stiffness: 400 }}>
              <Plus className="size-[18px]" />
            </motion.span>
            {!collapsed && t("New goal")}
          </Link>
        </div>

        <nav className={cn("mt-2 flex flex-1 flex-col gap-0.5 px-3", collapsed && "px-2")}>
          {NAV.map((item) => (
            <SideLink key={item.href} item={item} active={pathname.startsWith(item.href)} collapsed={collapsed} />
          ))}
          {user.isAdmin && <SideLink item={ADMIN_ITEM} active={pathname.startsWith("/admin")} collapsed={collapsed} />}
          <button
            data-guide="search"
            onClick={() => setPaletteOpen(true)}
            className={cn(
              "mt-3 flex h-10 items-center gap-3 rounded-full px-3.5 text-[14px] text-muted transition hover:bg-wash hover:text-ink",
              collapsed && "justify-center px-0",
            )}
          >
            <span className="grid size-5 place-items-center text-[13px]">⌘</span>
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{t("Search and commands")}</span>
                <Kbd>K</Kbd>
              </>
            )}
          </button>
        </nav>

        <div className={cn("space-y-2 p-3", collapsed && "p-2")}>
          {!collapsed && (
            <Link href="/stats" className="block rounded-2xl border border-line bg-surface-2 p-3 transition hover:border-line-strong">
              <div className="flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-1.5 font-medium text-ink">
                  <FlameIcon lit={user.streakToday} size={26} /> {user.streak} {plural(user.streak, lang, ["day", "days"], ["день", "дня", "дней"])}
                </span>
                <span className="text-muted">{t("Level")}{" "}{user.level}</span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-wash">
                <motion.div
                  className="h-full rounded-full bg-accent"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.round(user.progress * 100)}%` }}
                  transition={{ duration: 1, ease: [0.22, 0.7, 0.2, 1] }}
                />
              </div>
            </Link>
          )}
          <UserMenu user={user} collapsed={collapsed} />
          <button
            onClick={toggleCollapsed}
            className={cn(
              "flex h-9 w-full items-center gap-2 rounded-full px-3 text-[13px] text-faint transition hover:bg-wash hover:text-ink",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          >
            <motion.span animate={{ rotate: collapsed ? 180 : 0 }}>
              <ChevronsLeft className="size-4" />
            </motion.span>
            {!collapsed && t("Collapse")}
          </button>
        </div>
      </motion.aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/85 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/today" className="flex items-center gap-2">
          <Logo size={26} />
          <span className="text-[15px] font-semibold text-ink">{BRAND.short}</span>
        </Link>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <Link href="/stats" className="flex items-center gap-1 rounded-full bg-wash px-2.5 py-1 text-[13px] font-medium text-ink">
            <FlameIcon lit={user.streakToday} size={21} /> {user.streak}
          </Link>
          <UserMenu user={user} collapsed compact />
        </div>
      </header>

      <main className="min-h-[calc(100dvh-3.5rem)] pb-[calc(6rem+env(safe-area-inset-bottom))] lg:min-h-dvh lg:pb-10 lg:pl-[var(--side-w)] lg:transition-[padding] lg:duration-300">
        {user.isDemo && (
          <div className="border-b border-accent-line bg-accent-wash px-4 py-2 text-center text-[13px] text-accent-deep">
            {t("You are exploring a demo account: everything works, and it is removed after 7 days.")}{" "}
            <Link href="/login?mode=signup" className="tap inline-block font-semibold underline underline-offset-2">
              {t("Create your own")}</Link>
          </div>
        )}
        <div className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</div>
      </main>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex h-16 items-center justify-around rounded-[22px] border border-line bg-surface/90 px-2 shadow-[var(--shadow-float)] backdrop-blur-xl lg:hidden">
        {NAV.filter((n) => n.mobile).map((item, i) => {
          const active = pathname.startsWith(item.href);
          return (
            <React.Fragment key={item.href}>
            {i === 2 && (
              // The assistant lives in the middle of the tab bar on phones, so nothing floats over the page.
              <motion.button
                data-tour="assistant"
                whileTap={{ scale: 0.92 }}
                onClick={() => openAssistant()}
                className="relative -mt-7 grid size-14 shrink-0 place-items-center"
                aria-label={t("Open the Hobby Lifestyle Assistant")}
              >
                <motion.span className="absolute inset-0 rounded-full bg-accent/35" animate={{ scale: [1, 1.45], opacity: [0.5, 0] }} transition={{ duration: 2.4, repeat: Infinity }} />
                <span className="orb relative grid size-14 place-items-center rounded-full ring-4 ring-surface">
                  <Sparkles className="size-6 text-white" />
                </span>
              </motion.button>
            )}
            <Link
              href={item.href}
              prefetch={prefetchFor(item.href)}
              data-tour={item.tour}
              className={cn("relative flex min-w-0 max-w-16 flex-1 flex-col items-center gap-0.5 py-1 text-[11px]", active ? "text-ink" : "text-faint")}
            >
              {active && (
                <motion.span layoutId="tab-pill" className="absolute inset-x-2 -top-1 h-1 rounded-full bg-accent" />
              )}
              <item.icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
              {t(item.label)}
            </Link>
            </React.Fragment>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onShortcuts={() => setKeysOpen(true)} />
      <ShortcutsSheet open={keysOpen} onOpenChange={setKeysOpen} />
    </div>
  );
}

/** Only admins see it: statistics, the activity log, insights, announcements and the coach's controls. */
const ADMIN_ITEM = { href: "/admin", label: "Admin", icon: Shield, motion: "pulse" };

function SideLink({
  item,
  active,
  collapsed,
}: {
  item: { href: string; label: string; icon: LucideIcon; motion: string; tour?: string };
  active: boolean;
  collapsed: boolean;
}) {
  const t = useT();
  const link = (
    <motion.div initial="rest" whileHover="hover" animate="rest">
      <Link
        href={item.href}
        prefetch={prefetchFor(item.href)}
        data-tour={item.tour}
        className={cn(
          "relative flex h-10 items-center gap-3 rounded-full px-3.5 text-[14px] font-medium transition-colors",
          active ? "text-on-ink" : "text-body hover:bg-wash hover:text-ink",
          collapsed && "justify-center px-0",
        )}
      >
        {active && (
          <motion.span
            layoutId="side-active"
            className="absolute inset-0 rounded-full bg-ink"
            transition={{ type: "spring", stiffness: 480, damping: 38 }}
          />
        )}
        <span className="relative">
          <AnimatedIcon icon={item.icon} motion={item.motion as "bounce"} />
        </span>
        {!collapsed && <span className="relative">{t(item.label)}</span>}
      </Link>
    </motion.div>
  );
  return collapsed ? (
    <Tip content={t(item.label)} side="right">
      {link}
    </Tip>
  ) : (
    link
  );
}

function UserMenu({ user, collapsed, compact }: { user: ShellUser; collapsed: boolean; compact?: boolean }) {
  const t = useT();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  return (
    <DM.Root>
      <DM.Trigger asChild>
        <button
          // Named by its visible text (name and email); collapsed, by the name alone.
          aria-label={collapsed || compact ? user.name : undefined}
          data-guide="user-menu"
          className={cn(
            "flex w-full items-center gap-2.5 rounded-full p-1.5 text-left transition hover:bg-wash",
            (collapsed || compact) && "w-auto justify-center",
          )}
        >
          <Avatar name={user.name} image={user.image} color={user.color} size={compact ? 30 : 34} />
          {!collapsed && !compact && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-ink">{user.name}</span>
              <span className="block truncate text-[12px] text-faint">{shownEmail(user.email) || t("Passkey account")}</span>
            </span>
          )}
        </button>
      </DM.Trigger>
      <DM.Portal>
        <DM.Content
          side={compact ? "bottom" : "top"}
          align={compact ? "end" : "start"}
          sideOffset={8}
          className="z-[70] min-w-56 rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--shadow-float)]"
        >
          {compact &&
            NAV.filter((n) => !n.mobile).map((n) => (
              <MenuItem key={n.href} onSelect={() => router.push(n.href)} icon={n.icon}>
                {t(n.label)}
              </MenuItem>
            ))}
          {compact && <DM.Separator className="my-1 h-px bg-line" />}
          <MenuItem onSelect={() => router.push("/settings")} icon={Settings}>
            {t("Settings")}</MenuItem>
          <MenuItem onSelect={toggle} icon={dark ? Sun : Moon}>
            {dark ? t("Light theme") : t("Dark theme")}
          </MenuItem>
          {user.isAdmin && (
            <MenuItem onSelect={() => router.push("/admin")} icon={Shield}>
              {t("Admin")}</MenuItem>
          )}
          <DM.Separator className="my-1 h-px bg-line" />
          <MenuItem
            onSelect={async () => {
              await logSignOutAction().catch(() => {});
              await signOut();
              // Forget the pages kept for offline use (Today, lessons) and any unsent offline lessons.
              navigator.serviceWorker?.controller?.postMessage({ type: "clear-pages" });
              localStorage.removeItem("hl.pending");
              router.push("/");
              router.refresh();
            }}
            icon={LogOut}
          >
            {t("Sign out")}</MenuItem>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

function MenuItem({ children, icon: Icon, onSelect }: { children: React.ReactNode; icon: LucideIcon; onSelect: () => void }) {
  return (
    <DM.Item
      onSelect={onSelect}
      className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[14px] text-body outline-none data-[highlighted]:bg-wash data-[highlighted]:text-ink"
    >
      <Icon className="size-4" /> {children}
    </DM.Item>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <motion.h1
          className="title"
          initial={{ y: 10 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 0.7, 0.2, 1] }}
        >
          {title}
        </motion.h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[15px] text-muted max-sm:line-clamp-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const Presence = AnimatePresence;

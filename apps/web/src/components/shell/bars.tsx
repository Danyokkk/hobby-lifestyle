"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Sparkles, X } from "lucide-react";
import { BRAND } from "@hobby/config";
import { openAssistant } from "@/components/assistant/bus";
import { FlameIcon } from "@/components/ui/animated-icon";
import { plural } from "@/lib/i18n";
import { useLang, useT } from "@/lib/i18n-client";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { isPlace, PLACES } from "./nav";
import { NotificationBell } from "./notifications";
import type { ShellUser } from "./shell";
import { UserMenu } from "./user-menu";

/** The landing page's bar, continued: the name, the four places, the coach, and what is yours. */
export function TopBar({ user, pathname, onSearch }: { user: ShellUser; pathname: string; onSearch: () => void }) {
  const t = useT();
  const lang = useLang();
  return (
    <header className="bar sticky top-0 z-30 border-b">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-2 px-4 sm:px-6 lg:h-16">
        <Link href="/today" className="flex shrink-0 items-center gap-2.5" aria-label={BRAND.name}>
          <Logo size={28} />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink max-[359px]:hidden lg:hidden xl:inline">{BRAND.name}</span>
        </Link>
        <nav aria-label={t("Main")} className="mx-auto hidden items-center gap-1 lg:flex">
          {PLACES.map((p) => {
            const active = isPlace(p, pathname);
            return (
              <Link
                key={p.href}
                href={p.href}
                prefetch
                data-tour={p.id}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex h-10 items-center rounded-full px-4 text-[14px] font-medium transition-colors", active ? "text-ink" : "text-muted hover:text-ink")}
              >
                {active && <motion.span layoutId="place" className="absolute inset-0 rounded-full bg-wash" transition={{ type: "spring", stiffness: 480, damping: 40 }} />}
                <span className="relative">{t(p.label)}</span>
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          {user.streak > 0 && (
            <Link
              href="/stats"
              className="flex h-10 items-center gap-1 rounded-full px-2.5 text-[14px] font-semibold text-ink transition hover:bg-wash"
              aria-label={`${user.streak} ${plural(user.streak, lang, ["day in a row", "days in a row"], ["день подряд", "дня подряд", "дней подряд"])}`}
            >
              <FlameIcon lit={user.streakToday} size={22} />
              <span className="tabular">{user.streak}</span>
            </Link>
          )}
          <NotificationBell />
          <button
            data-tour="assistant"
            onClick={() => openAssistant()}
            className="mx-1 hidden h-10 items-center gap-2 rounded-full border border-line-strong bg-surface pl-1.5 pr-4 text-[14px] font-medium text-ink transition hover:border-line-heavy hover:bg-surface-2 lg:flex"
          >
            <span className="orb grid size-7 place-items-center rounded-full">
              <Sparkles className="size-3.5 text-white" aria-hidden />
            </span>
            {t("Coach")}
          </button>
          <UserMenu user={user} onSearch={onSearch} />
        </div>
      </div>
    </header>
  );
}

/** Phones and tablets: the same four places and the coach in the middle, always within reach of a thumb. */
export function TabBar({ pathname }: { pathname: string }) {
  const t = useT();
  return (
    <nav aria-label={t("Main")} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto grid h-16 max-w-[560px] grid-cols-5 items-stretch px-1">
        {PLACES.map((p, i) => {
          const active = isPlace(p, pathname);
          return (
            <span key={p.href} className="contents">
              {i === 2 && (
                <button data-tour="assistant" onClick={() => openAssistant()} className="flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted">
                  <span className="orb grid size-7 place-items-center rounded-full">
                    <Sparkles className="size-3.5 text-white" aria-hidden />
                  </span>
                  {t("Coach")}
                </button>
              )}
              <Link
                href={p.href}
                prefetch
                data-tour={p.id}
                aria-current={active ? "page" : undefined}
                className={cn("flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors", active ? "text-ink" : "text-muted")}
              >
                <span className="relative grid h-7 w-12 place-items-center">
                  {active && <motion.span layoutId="tab" className="absolute inset-0 rounded-full bg-wash" transition={{ type: "spring", stiffness: 480, damping: 40 }} />}
                  <p.icon className="relative size-[21px]" strokeWidth={active ? 2 : 1.6} aria-hidden />
                </span>
                {t(p.label)}
              </Link>
            </span>
          );
        })}
      </div>
    </nav>
  );
}

/** While somebody answers a few questions, there is nothing else on screen: the name, and a way out. */
export function FocusBar({ canLeave }: { canLeave: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <header className="relative z-30">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between px-4 sm:px-6 lg:h-16">
        <span className="flex items-center gap-2.5">
          <Logo size={28} />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">{BRAND.name}</span>
        </span>
        {canLeave && (
          <button onClick={() => router.push("/goals")} aria-label={t("Close")} className="grid size-10 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink">
            <X className="size-5" />
          </button>
        )}
      </div>
    </header>
  );
}

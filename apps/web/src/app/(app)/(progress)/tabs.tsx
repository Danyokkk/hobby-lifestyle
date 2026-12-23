"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { useT } from "@/lib/i18n-client";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/stats", label: "Overview" },
  { href: "/habits", label: "Habits" },
  { href: "/community", label: "Leaderboard" },
];

export function ProgressTabs() {
  const t = useT();
  const pathname = usePathname();
  return (
    <nav aria-label={t("Progress")} className="mb-8 inline-flex rounded-full border border-line bg-surface-2 p-1 max-sm:flex">
      {TABS.map((x) => {
        const on = pathname === x.href;
        return (
          <Link key={x.href} href={x.href} aria-current={on ? "page" : undefined} className={cn("relative flex h-9 items-center justify-center rounded-full px-4 text-[14px] font-medium transition-colors max-sm:flex-1 max-sm:px-1 max-sm:text-[13px]", on ? "text-on-ink" : "text-muted hover:text-ink")}>
            {on && <motion.span layoutId="progress-tab" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <span className="relative truncate">{t(x.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

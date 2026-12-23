"use client";
import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n-client";
import { cn } from "@/lib/utils";
import { FocusBar, TabBar, TopBar } from "./bars";
// Opened on demand (⌘K, ⌘/): loaded after the page is ready, not with it.
const CommandPalette = dynamic(() => import("./command").then((m) => m.CommandPalette), { ssr: false });
const ShortcutsSheet = dynamic(() => import("./shortcuts").then((m) => m.ShortcutsSheet), { ssr: false });

export type ShellUser = {
  name: string;
  email: string;
  image: string | null;
  isDemo: boolean;
  isAdmin: boolean;
  color: string;
  streak: number;
  streakToday: boolean;
  /** Has a hobby already: the first questions can be left. */
  started: boolean;
};

/** `layers`: the coach, the tour and everything else that floats. Beside the page, not in it, so nothing of the frame covers them. */
export function Shell({ user, layers, children }: { user: ShellUser; layers: React.ReactNode; children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [keysOpen, setKeysOpen] = React.useState(false);
  const focused = pathname === "/new";

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "/") {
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

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {focused ? <FocusBar canLeave={user.started} /> : <TopBar user={user} pathname={pathname} onSearch={() => setPaletteOpen(true)} />}

      {/* Pulled up under the bar, so a page's warm light starts at the very top. */}
      <main className={focused ? "relative isolate -mt-14 flex flex-1 flex-col pt-14 lg:-mt-16 lg:pt-16" : "relative isolate -mt-14 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-14 lg:-mt-16 lg:pb-16 lg:pt-16"}>
        {user.isDemo && !focused && (
          <p className="px-4 pt-3 text-center text-[13px] text-muted">
            {t("Demo account, removed after 7 days.")}{" "}
            <Link href="/start" prefetch={false} className="tap inline-block font-medium text-ink underline underline-offset-4">
              {t("Create your own")}
            </Link>
          </p>
        )}
        <div className={cn("mx-auto w-full max-w-[1180px] px-4 sm:px-6", focused ? "flex flex-1 flex-col pt-4 sm:py-8" : "py-7 lg:py-10")}>{children}</div>
      </main>

      {!focused && <TabBar pathname={pathname} />}
      {layers}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onShortcuts={() => setKeysOpen(true)} />
      <ShortcutsSheet open={keysOpen} onOpenChange={setKeysOpen} />
    </div>
  );
}

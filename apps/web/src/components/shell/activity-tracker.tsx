"use client";
import * as React from "react";
import { usePathname } from "next/navigation";

/**
 * Sends the pages someone opens, and how long they stayed, to the activity log: one row per visit when they
 * leave it, in batches, and on leaving the tab (sendBeacon survives closing it). Time in a hidden tab does
 * not count; coming back continues the visit (marked `cont`, so it is not counted twice). Paths only.
 */
type Visit = { path: string; ms: number; cont?: boolean };
const queue: Visit[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length) return;
  const payload = JSON.stringify({ pages: queue.splice(0, 30) });
  if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/activity", new Blob([payload], { type: "text/plain" }))) return;
  void fetch("/api/activity", { method: "POST", body: payload, keepalive: true }).catch(() => {});
}

export function ActivityTracker() {
  const pathname = usePathname();
  const current = React.useRef<{ path: string; since: number; cont: boolean } | null>(null);
  const close = React.useCallback(() => {
    const c = current.current;
    if (!c) return;
    queue.push({ path: c.path, ms: Date.now() - c.since, ...(c.cont ? { cont: true } : {}) });
  }, []);
  React.useEffect(() => {
    if (current.current?.path === pathname) return;
    close();
    current.current = { path: pathname, since: Date.now(), cont: false };
    timer ??= setTimeout(flush, 8000);
  }, [pathname, close]);
  React.useEffect(() => {
    const onVisibility = () => {
      const c = current.current;
      if (document.visibilityState === "hidden") {
        close();
        if (c) c.cont = true;
        flush();
      } else if (c) c.since = Date.now();
    };
    // Safari sends pagehide more reliably than visibilitychange when a tab closes.
    const onHide = () => {
      if (document.visibilityState !== "hidden") {
        close();
        if (current.current) current.current.cont = true;
      }
      flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
    };
  }, [close]);
  return null;
}

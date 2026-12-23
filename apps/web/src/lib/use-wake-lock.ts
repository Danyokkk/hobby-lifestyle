"use client";
import * as React from "react";

/**
 * Keeps the screen on while `on` (a session's timer is running): the phone lies next to the guitar and nobody
 * touches it. The browser lets go when the page is hidden, so it is asked again on return. Where a browser cannot
 * do it, or the battery saver says no, the screen simply behaves as always.
 */
export function useWakeLock(on: boolean) {
  React.useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) void got.release().catch(() => undefined);
        else lock = got;
      } catch {
        // Not allowed right now.
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);
}

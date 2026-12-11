"use client";
import * as React from "react";

/**
 * Local state that starts from a server value and resets whenever that value changes
 * (for example after router.refresh()). React's "adjust state when a prop changes" pattern:
 * no effect, no extra render pass.
 */
export function useSynced<T>(value: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = React.useState(value);
  const [prev, setPrev] = React.useState(value);
  if (!Object.is(prev, value)) {
    setPrev(value);
    setState(value);
  }
  return [state, setState];
}

const noop = () => () => {};

/** A value only the browser knows (time of day, locale…); `server` is used while rendering on the server. */
export function useClientValue<T>(get: () => T, server: T): T {
  return React.useSyncExternalStore(noop, get, () => server);
}

/** Dark mode, shared by every component and kept in sync with the <html class="dark"> switch. */
function subscribeTheme(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}
export function useDark() {
  return React.useSyncExternalStore(subscribeTheme, () => document.documentElement.classList.contains("dark"), () => false);
}

/** A boolean saved in localStorage, shared across components and tabs. */
export function useStoredFlag(key: string, on: string): [boolean, (v: boolean) => void] {
  const subscribe = React.useCallback(
    (cb: () => void) => {
      const onStorage = (e: StorageEvent) => e.key === key && cb();
      const onLocal = (e: Event) => (e as CustomEvent<string>).detail === key && cb();
      window.addEventListener("storage", onStorage);
      window.addEventListener("hobby:stored", onLocal);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("hobby:stored", onLocal);
      };
    },
    [key],
  );
  const value = React.useSyncExternalStore(subscribe, () => localStorage.getItem(key) === on, () => false);
  const set = React.useCallback(
    (v: boolean) => {
      localStorage.setItem(key, v ? on : "off");
      window.dispatchEvent(new CustomEvent("hobby:stored", { detail: key }));
    },
    [key, on],
  );
  return [value, set];
}

/** The current time, refreshed every `ms` (for live countdowns). 0 on the server. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = React.useState(0);
  React.useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, ms);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ms]);
  return now;
}

/**
 * Which session's drawer is open. Keeps the id, and hands back the newest copy of that row from
 * the lists on screen, so the drawer shows fresh data after router.refresh() (done → undo, move…).
 * Falls back to the row as it was when opened if it has left every list.
 */
export function useOpenRow<T extends { s: { id: string } }>(...lists: (readonly (T | null | undefined)[])[]) {
  const [open, setOpen] = React.useState<T | null>(null);
  let live: T | null = open;
  if (open) {
    for (const list of lists) {
      const hit = list.find((r) => r?.s.id === open.s.id);
      if (hit) {
        live = hit;
        break;
      }
    }
  }
  return [live, setOpen] as const;
}

/** A short list of strings saved in localStorage (for example notices already seen), kept for this device. */
export function useStoredList(key: string): [string[], (v: string[]) => void] {
  const subscribe = React.useCallback(
    (cb: () => void) => {
      const onLocal = (e: Event) => (e as CustomEvent<string>).detail === key && cb();
      window.addEventListener("hobby:stored", onLocal);
      return () => window.removeEventListener("hobby:stored", onLocal);
    },
    [key],
  );
  const raw = React.useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? "[]", () => "[]");
  const value = React.useMemo(() => {
    try {
      const v = JSON.parse(raw) as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);
  const set = React.useCallback(
    (v: string[]) => {
      localStorage.setItem(key, JSON.stringify(v.slice(-50)));
      window.dispatchEvent(new CustomEvent("hobby:stored", { detail: key }));
    },
    [key],
  );
  return [value, set];
}

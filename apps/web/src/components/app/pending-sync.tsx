"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { completeSessionAction } from "@/app/actions";
import { useT } from "@/lib/i18n-client";

/** Lessons finished without a connection wait here, on this device, until the app is online again. */
const KEY = "hl.pending";
type Pending = { id: string; focusSeconds: number; note: string; minutes?: number; at: number };

function read(): Pending[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Pending[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function queueCompletion(p: Omit<Pending, "at">) {
  const list = read().filter((x) => x.id !== p.id);
  list.push({ ...p, at: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** Sends the waiting lessons as soon as there is a connection (on load and whenever the browser comes online). */
export function PendingSync() {
  const t = useT();
  const router = useRouter();
  React.useEffect(() => {
    let busy = false;
    const flush = async () => {
      if (busy || !navigator.onLine) return;
      const list = read();
      if (!list.length) return;
      busy = true;
      let sent = 0;
      for (const p of list) {
        try {
          await completeSessionAction(p.id, { focusSeconds: p.focusSeconds, note: p.note || undefined, minutes: p.minutes });
          localStorage.setItem(KEY, JSON.stringify(read().filter((x) => x.id !== p.id)));
          sent++;
        } catch {
          break; // still offline or the server is busy: try again later
        }
      }
      busy = false;
      if (sent) {
        toast(t("Your offline practice is saved"), { description: t("XP and your streak are up to date.") });
        router.refresh();
      }
    };
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [router, t]);
  return null;
}

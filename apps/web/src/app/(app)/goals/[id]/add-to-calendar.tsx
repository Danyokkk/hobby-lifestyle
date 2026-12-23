"use client";
import * as React from "react";
import { toast } from "sonner";
import { Bell, CalendarCheck2, Check, Download } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { authClient } from "@/lib/auth-client";
import { CALENDAR_SCOPES } from "@/lib/google-scopes";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/primitives";
import { usePwa } from "@/components/pwa";

/** After a plan is built (and from the goal page): put the lessons in a calendar, and get reminders. */
export function AddToCalendar({ open, onOpenChange, goalId, lessons, google }: { open: boolean; onOpenChange: (v: boolean) => void; goalId: string; lessons: number; google: boolean }) {
  const t = useT();
  const pwa = usePwa();
  const [busy, setBusy] = React.useState(false);
  const [pushNote, setPushNote] = React.useState("");
  return (
    <Sheet open={open} onOpenChange={onOpenChange} side="center" title={t("Put your plan in your calendar")} description={t("{n} sessions, each with a reminder 15 minutes before.", { n: lessons })}>
      <div className="grid gap-2.5">
        {google ? (
          <div className="flex items-center gap-3 rounded-2xl bg-green-bg p-4 text-green">
            <CalendarCheck2 className="size-5 shrink-0" />
            <div className="text-[14px]">
              <div className="font-semibold">{t("Already in your Google Calendar")}</div>
              <div className="opacity-80">{t("Planned around your busy times. Move a session there and your plan follows.")}</div>
            </div>
          </div>
        ) : (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await authClient.linkSocial({ provider: "google", scopes: CALENDAR_SCOPES, callbackURL: `/goals/${goalId}?calendar=1` });
              } catch {
                setBusy(false);
                toast.error(t("That did not work. Try again."));
              }
            }}
            className="flex items-center gap-3 rounded-2xl border border-line p-4 text-left transition hover:border-line-strong disabled:opacity-60"
          >
            <GoogleCal />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{t("Google Calendar")}</span>
              <span className="block text-[13px] text-muted">{t("Changes go both ways, and new plans fit around your busy times.")}</span>
            </span>
            <span className="rounded-full bg-ink px-3 py-1.5 text-[12px] font-medium text-on-ink">{busy ? "…" : t("Connect")}</span>
          </button>
        )}
        <a href={`/api/calendar/ics?goal=${goalId}`} className="flex items-center gap-3 rounded-2xl border border-line p-4 transition hover:border-line-strong">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-wash text-ink">
            <Download className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-ink">{t("Apple Calendar, Outlook and others")}</span>
            <span className="block text-[13px] text-muted">{t("Download your sessions as a calendar file (.ics).")}</span>
          </span>
        </a>
        {pwa.push !== "on" && pwa.push !== "unknown" && pwa.push !== "unsupported" && (
          <button
            disabled={pwa.busy || pwa.push === "denied"}
            onClick={async () => {
              const problem = await pwa.enablePush();
              setPushNote(!problem ? t("Reminders are on. A test notification is on its way.") : problem === "denied" ? t("Notifications are blocked for this site. Allow them in the browser settings.") : t("This browser cannot show reminders."));
            }}
            className="flex items-center gap-3 rounded-2xl border border-line p-4 text-left transition hover:border-line-strong disabled:opacity-60"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-wash text-accent-deep">
              {pushNote ? <Check className="size-5" /> : <Bell className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{t("Reminders on this device")}</span>
              <span className="block text-[13px] text-muted">{pushNote || t("A notification 15 minutes before each session.")}</span>
            </span>
          </button>
        )}
      </div>
      <Button variant="ghost" className="mt-4 w-full" onClick={() => onOpenChange(false)}>
        {t("Done")}
      </Button>
    </Sheet>
  );
}

function GoogleCal() {
  return (
    <svg viewBox="0 0 48 48" className="size-10 shrink-0" aria-hidden>
      <rect x="6" y="6" width="36" height="36" rx="8" fill="#fff" stroke="#dadce0" />
      <path d="M6 14a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v2H6z" fill="#4285f4" />
      <text x="24" y="35" textAnchor="middle" fontSize="15" fontWeight="700" fill="#1a73e8" fontFamily="system-ui">31</text>
    </svg>
  );
}

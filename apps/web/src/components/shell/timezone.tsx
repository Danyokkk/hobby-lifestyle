"use client";
import * as React from "react";
import { updateProfileAction } from "@/app/actions";

/** Saves the browser's time zone once, so Google Calendar events land at the right local time. */
export function TimezoneSync({ current }: { current: string }) {
  React.useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Best effort: if a page change cuts it off, the next page load tries again.
    if (tz && tz !== current) updateProfileAction({ timezone: tz }).catch(() => {});
  }, [current]);
  return null;
}

"use client";
import * as React from "react";
import { updateProfileAction } from "@/app/actions";

/** Saves the browser's time zone once, so Google Calendar events land at the right local time. */
export function TimezoneSync({ current }: { current: string }) {
  React.useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz !== current) void updateProfileAction({ timezone: tz });
  }, [current]);
  return null;
}

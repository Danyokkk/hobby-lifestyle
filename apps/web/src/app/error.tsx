"use client";
import * as React from "react";
import { CrashPage, HealingPage } from "@/components/app/trouble";
import { reloadCanFix, reloadForChunkError } from "@/lib/chunk-reload";

/** Any page that crashes shows this instead of a blank screen; a missing code file just reloads. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // About to reload by itself: no alarm for something that fixes itself in a moment.
  const [healing] = React.useState(() => reloadCanFix(error));
  React.useEffect(() => {
    if (!reloadForChunkError(error)) console.error(error);
  }, [error]);
  return healing ? <HealingPage /> : <CrashPage reference={error.digest} onRetry={reset} />;
}

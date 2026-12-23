"use client";
import * as React from "react";
import { Logo } from "@/components/shell/logo";
import { reloadCanFix, reloadForChunkError } from "@/lib/chunk-reload";

/** Any page that crashes shows this instead of a blank screen; a missing code file just reloads. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // About to reload by itself: no alarm for something that fixes itself in a moment.
  const [healing] = React.useState(() => reloadCanFix(error));
  React.useEffect(() => {
    if (!reloadForChunkError(error)) console.error(error);
  }, [error]);
  if (healing)
    return (
      <main className="grid min-h-dvh place-items-center bg-surface" role="status" aria-label="Loading">
        <Logo size={56} />
      </main>
    );
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-6 text-center">
      <div>
        <div className="mx-auto w-fit">
          <Logo size={56} animate={false} />
        </div>
        <h1 className="mt-6 text-[32px] font-bold tracking-[-0.03em] text-ink">Something went wrong</h1>
        <p className="mx-auto mt-2 max-w-sm text-muted">Nothing is lost. Try again, and if it keeps happening, reload the page.</p>
        {error.digest && <p className="mt-2 font-mono text-[12px] text-faint">Ref {error.digest}</p>}
        <div className="mt-6 flex justify-center gap-2.5">
          <button onClick={() => reset()} className="inline-flex h-11 items-center rounded-full bg-ink px-5 font-medium text-on-ink">Try again</button>
          <button onClick={() => window.location.reload()} className="inline-flex h-11 items-center rounded-full border border-line px-5 font-medium text-ink">Reload</button>
        </div>
      </div>
    </main>
  );
}

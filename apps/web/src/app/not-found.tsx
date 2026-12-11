import Link from "next/link";
import { Logo } from "@/components/shell/logo";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid h-dvh place-items-center bg-surface px-6 text-center">
      <div>
        <div className="mx-auto w-fit">
          <Logo size={56} animate={false} />
        </div>
        <p className="mt-6 font-mono text-[13px] tracking-wide text-faint">404</p>
        <h1 className="mt-1 text-[32px] font-bold tracking-[-0.03em] text-ink">This page does not exist</h1>
        <p className="mx-auto mt-2 max-w-sm text-muted">The link may be old or mistyped. Your plan and progress are safe.</p>
        <div className="mt-6 flex justify-center gap-2.5">
          <Link href="/today" className="inline-flex h-11 items-center rounded-full bg-ink px-5 font-medium text-on-ink">Go to today</Link>
          <Link href="/" className="inline-flex h-11 items-center rounded-full border border-line px-5 font-medium text-ink">Home</Link>
        </div>
      </div>
    </main>
  );
}

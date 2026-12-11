import { Logo } from "@/components/shell/logo";

export const metadata = { title: "Offline" };
export const dynamic = "force-static";

/** Shown by the service worker when there is no connection. */
export default function OfflinePage() {
  return (
    <main className="grid h-dvh place-items-center bg-[#0a0a0a] px-6 text-center text-white">
      <div>
        <div className="mx-auto w-fit">
          <Logo size={56} animate={false} />
        </div>
        <h1 className="mt-6 text-[32px] font-bold tracking-[-0.03em]">You are offline</h1>
        <p className="mx-auto mt-2 max-w-sm text-white/65">Your plan is safe. Practise anyway, then mark the session done when you are back online.</p>
        <a href="/today" className="mt-6 inline-flex h-11 items-center rounded-full bg-white px-5 font-medium text-black">Try again</a>
      </div>
    </main>
  );
}

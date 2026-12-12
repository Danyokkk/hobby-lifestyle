import Link from "next/link";
import { BRAND } from "@hobby/config";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <Link href="/" className="tap inline-block text-[14px] text-muted hover:text-ink">← {BRAND.name}</Link>
      <h1 className="title mt-6">{title}</h1>
      <p className="mt-2 text-[14px] text-faint">Last updated {updated}</p>
      <div className="mt-10 space-y-5 text-[15px] leading-relaxed text-body [&_h2]:mt-10 [&_h2]:text-[19px] [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </main>
  );
}

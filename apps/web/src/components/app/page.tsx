import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** The one word that matters in a headline, in the landing page's orange. */
export function Hot({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("hot", className)}>{children}</span>;
}

/** The landing page's warm light and dot grid, behind the moments that matter: Today, the first questions, a finish. */
export function Dawn() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] overflow-hidden">
      <div className="dawn absolute inset-0" />
      <div className="dotgrid absolute inset-0 [mask-image:radial-gradient(ellipse_70%_80%_at_50%_0%,black,transparent)]" />
    </div>
  );
}

/** Every page opens the same way: what it says, one line of help when it is needed, and its actions. */
export function PageHeader({ title, subtitle, back, actions }: { title: React.ReactNode; subtitle?: React.ReactNode; back?: { href: string; label: string }; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 lg:mb-9">
      {back && (
        <Link href={back.href} className="tap mb-3 inline-flex items-center gap-1.5 text-[14px] text-muted transition hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
      )}
      <div className={cn("flex flex-wrap justify-between gap-x-3 gap-y-5 sm:gap-x-8", subtitle ? "items-end" : "items-center")}>
        <div className="min-w-0 max-w-3xl">
          <h1 className="title text-balance">{title}</h1>
          {subtitle && <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

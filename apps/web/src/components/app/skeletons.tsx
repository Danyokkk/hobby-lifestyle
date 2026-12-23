"use client";
import { useT } from "@/lib/i18n-client";

/** Placeholders shown while a page loads: the same shapes as the real page, so nothing jumps. */
const Bone = ({ className }: { className: string }) => <div className={`skeleton ${className}`} />;

function Loading({ children }: { children: React.ReactNode }) {
  const t = useT();
  return (
    <div role="status" aria-busy="true" aria-label={t("Loading…")}>
      {children}
    </div>
  );
}

/** Today: the centred headline with its two buttons, then the week. */
export function TodaySkeleton() {
  return (
    <Loading>
      <div className="flex flex-col items-center py-8 sm:py-16">
        <Bone className="h-5 w-56 max-w-full rounded-full" />
        <Bone className="mt-4 h-12 w-80 max-w-full rounded-2xl sm:h-16 sm:w-[460px]" />
        <Bone className="mt-5 h-5 w-96 max-w-full rounded-full" />
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Bone className="h-14 w-full rounded-full sm:w-48" />
          <Bone className="h-14 w-full rounded-full sm:w-60" />
        </div>
      </div>
      <Bone className="mt-8 h-60 rounded-[28px]" />
    </Loading>
  );
}

/** A title, then panels (Hobbies, Progress). */
export function PanelsSkeleton({ panels = ["h-32", "h-32"] }: { panels?: string[] }) {
  return (
    <Loading>
      <Bone className="mb-9 h-10 w-64 max-w-full rounded-2xl" />
      <div className="grid gap-4">
        {panels.map((h, i) => (
          <Bone key={i} className={`${h} rounded-[28px]`} />
        ))}
      </div>
    </Loading>
  );
}

export function PlannerSkeleton() {
  return (
    <Loading>
      <div className="mb-9 flex items-center justify-between gap-4">
        <Bone className="h-10 w-40 rounded-2xl" />
        <Bone className="h-10 w-40 rounded-full" />
      </div>
      <div className="mb-4 flex items-center justify-between gap-4">
        <Bone className="h-6 w-52 rounded-full" />
        <Bone className="hidden h-10 w-48 rounded-full sm:block" />
      </div>
      <Bone className="h-[64vh] rounded-[24px]" />
    </Loading>
  );
}

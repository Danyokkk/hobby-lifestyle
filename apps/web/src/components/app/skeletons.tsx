/** Placeholders shown while a page loads: the same shapes as the real page, so nothing jumps. */
export function PageSkeleton({ hero = true }: { hero?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-8 space-y-3">
        <div className="skeleton h-3 w-32" />
        <div className="skeleton h-9 w-72 max-w-full" />
        <div className="skeleton h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          {hero && <div className="skeleton h-64 rounded-[28px]" />}
          <div className="skeleton h-44 rounded-[24px]" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="skeleton h-48 rounded-[24px]" />
            <div className="skeleton h-48 rounded-[24px]" />
          </div>
        </div>
        <div className="space-y-5">
          <div className="skeleton h-56 rounded-[24px]" />
          <div className="skeleton h-40 rounded-[24px]" />
        </div>
      </div>
    </div>
  );
}

export function PlannerSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton h-9 w-64 max-w-full" />
        </div>
        <div className="skeleton h-10 w-72 max-w-full rounded-full" />
      </div>
      <div className="skeleton mb-4 h-12 rounded-full" />
      <div className="skeleton h-[60vh] rounded-[24px]" />
    </div>
  );
}

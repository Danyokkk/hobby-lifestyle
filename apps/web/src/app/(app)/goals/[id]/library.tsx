"use client";
import * as React from "react";
import { BookOpen, ExternalLink, GraduationCap, Play, RefreshCw, Smartphone, Tv, Youtube, type LucideIcon } from "lucide-react";
import type { LibraryItem } from "@hobby/db";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n-client";
import { cn, hostOf, youtubeId } from "@/lib/utils";

const KIND: Record<LibraryItem["kind"], { label: string; icon: LucideIcon }> = {
  video: { label: "Video", icon: Youtube },
  course: { label: "Course", icon: GraduationCap },
  channel: { label: "Channel", icon: Tv },
  article: { label: "Article", icon: BookOpen },
  app: { label: "App", icon: Smartphone },
  book: { label: "Book", icon: BookOpen },
};
const FIRST = 6;

/** Free lessons for this plan, every link checked: what fits this week first, the rest one tap away. */
export function Library({ goalId, initial, ready, week }: { goalId: string; initial: LibraryItem[]; ready: boolean; week: number }) {
  const t = useT();
  const [items, setItems] = React.useState(initial);
  const [loading, setLoading] = React.useState(!ready || !initial.length);
  const [all, setAll] = React.useState(false);

  React.useEffect(() => {
    if (ready && initial.length) return;
    let live = true;
    void requestLibrary(goalId, false).then((list) => {
      if (!live) return;
      if (list) setItems(list);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [goalId, ready, initial.length]);
  const load = async () => {
    setLoading(true);
    const list = await requestLibrary(goalId, true);
    if (list) setItems(list);
    setLoading(false);
  };

  const sorted = [...items].sort((a, b) => Number(b.week === week) - Number(a.week === week));
  const shown = all ? sorted : sorted.slice(0, FIRST);

  return (
    <section className="panel px-4 sm:px-7" data-guide="goal-library" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 sm:py-5">
        <p className="min-w-0 flex-1 basis-60 text-[15px] text-muted">{t("Free videos and courses your coach picked for this plan. Every link was checked.")}</p>
        <Button size="sm" variant="soft" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn(loading && "animate-spin")} /> {loading ? t("Looking…") : t("Find new ones")}
        </Button>
      </div>
      {loading && !items.length ? (
        <div className="space-y-4 py-5">
          <p className="text-[14px] text-muted">{t("Your coach is looking for the best free lessons. This takes up to a minute.")}</p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="skeleton h-16 w-28 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-3/5" />
                <div className="skeleton h-3 w-2/5" />
              </div>
            </div>
          ))}
        </div>
      ) : !items.length ? (
        <p className="py-10 text-center text-[15px] text-muted">
          {t("Nothing found right now.")}{" "}
          <button onClick={() => void load()} className="tap font-medium text-ink underline underline-offset-4">
            {t("Try again")}
          </button>
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {shown.map((x) => (
              <Item key={x.url} x={x} current={x.week === week} />
            ))}
          </ul>
          {sorted.length > FIRST && (
            <div className="border-t border-line py-3 text-center">
              <Button variant="ghost" onClick={() => setAll((v) => !v)}>
                {all ? t("Show fewer") : t("Show all {n}", { n: sorted.length })}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Item({ x, current }: { x: LibraryItem; current: boolean }) {
  const t = useT();
  const vid = youtubeId(x.url);
  const kind = KIND[x.kind];
  return (
    <li>
      <a href={x.url} target="_blank" rel="noreferrer" className="group -mx-2 flex items-center gap-4 rounded-2xl px-2 py-3.5 transition hover:bg-wash/60">
        <span className="relative grid h-16 w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-wash">
          {vid ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnails, any size */}
              <img src={`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover" />
              <span className="absolute grid size-8 place-items-center rounded-full bg-black/60 text-white">
                <Play className="size-3.5 translate-x-px fill-current" aria-hidden />
              </span>
            </>
          ) : (
            <kind.icon className="size-6 text-muted" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-medium leading-snug text-ink wrap-anywhere">{x.title}</span>
          {x.why && <span className="mt-0.5 line-clamp-1 text-[13px] text-body wrap-anywhere">{x.why}</span>}
          <span className="mt-0.5 block truncate text-[13px] text-muted">
            {t(kind.label)}, {x.source || hostOf(x.url)}
            {current ? <span className="font-medium text-accent-deep">, {t("for this week")}</span> : x.week > 0 ? `, ${t("week {n}", { n: x.week })}` : ""}
          </span>
        </span>
        <ExternalLink className="size-4 shrink-0 text-faint transition group-hover:text-ink" aria-hidden />
      </a>
    </li>
  );
}

async function requestLibrary(goalId: string, refresh: boolean): Promise<LibraryItem[] | null> {
  try {
    const r = await fetch(`/api/goals/${goalId}/library${refresh ? "?refresh=1" : ""}`, { method: "POST" });
    return ((await r.json()) as { items?: LibraryItem[] }).items ?? null;
  } catch {
    return null;
  }
}

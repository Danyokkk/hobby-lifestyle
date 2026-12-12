"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellOff, CheckCheck, Settings2 } from "lucide-react";
import { PageHeader } from "@/components/shell/shell";
import { updateLook, useAgo } from "@/components/shell/notifications";
import { Button } from "@/components/ui/button";
import { noticeText, type StoredNotice } from "@/lib/notices";
import { useLang, useT } from "@/lib/i18n-client";
import { cn } from "@/lib/utils";

const FILTERS = [
  ["all", "All"],
  ["unread", "Unread"],
  ["security", "Security"],
  ["achievement", "Achievements"],
  ["coach", "Coach"],
  ["announcement", "News"],
] as const;

/** Every stored notification, newest first: filter, mark read, load older ones. */
export function NotificationsView({ initial }: { initial: StoredNotice[] }) {
  const t = useT();
  const lang = useLang();
  const ago = useAgo();
  const router = useRouter();
  const [items, setItems] = React.useState(initial);
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number][0]>("all");
  const [more, setMore] = React.useState(initial.length >= 40);
  const [loading, setLoading] = React.useState(false);
  const unread = items.filter((n) => !n.readAt).length;
  const shown = items.filter((n) => (filter === "all" ? true : filter === "unread" ? !n.readAt : n.kind === filter));

  const read = async (ids: string[] | "all") => {
    const now = new Date().toISOString();
    setItems((xs) => xs.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, readAt: n.readAt ?? now } : n)));
    await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ read: ids }) }).catch(() => {});
    router.refresh();
  };
  const older = async () => {
    setLoading(true);
    try {
      const last = items[items.length - 1];
      const r = await fetch(`/api/notifications?only=updates&limit=40${last ? `&before=${encodeURIComponent(last.createdAt)}` : ""}`);
      const j = (await r.json()) as { updates?: StoredNotice[] };
      const got = j.updates ?? [];
      setItems((xs) => [...xs, ...got.filter((g) => !xs.some((x) => x.id === g.id))]);
      setMore(got.length >= 40);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow={t("Notifications")}
        title={t("Notifications")}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings#notifications">
                <Settings2 /> {t("Settings")}
              </Link>
            </Button>
            <Button variant="soft" size="sm" disabled={!unread} onClick={() => void read("all")}>
              <CheckCheck /> {t("Mark all read")}
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label={t("Filter")}>
        {FILTERS.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={filter === k}
            onClick={() => setFilter(k)}
            className={cn("h-8 rounded-full px-3.5 text-[13px] font-medium transition", filter === k ? "bg-ink text-on-ink" : "bg-wash text-body hover:bg-line")}
          >
            {t(label)}
            {k === "unread" && unread > 0 ? ` · ${unread}` : ""}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="card grid place-items-center gap-2 px-6 py-14 text-center">
          <BellOff className="size-6 text-muted" />
          <p className="text-[15px] font-medium text-ink">{t("Nothing here yet")}</p>
          <p className="max-w-sm text-[14px] text-muted">{t("Sign-ins from new devices, achievements and news from the team will show up here.")}</p>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden p-0">
          {shown.map((n) => {
            const text = noticeText(n, lang);
            const look = updateLook(n);
            return (
              <li key={n.id}>
                <Link href={n.href} onClick={() => !n.readAt && void read([n.id])} className={cn("flex items-start gap-3 px-4 py-3.5 transition hover:bg-wash", !n.readAt && "bg-accent-wash/30")}>
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", look.tone)}>{look.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-ink">{text.title}</span>
                    {text.body && <span className="mt-0.5 block whitespace-pre-line break-words text-[14px] leading-snug text-muted">{text.body}</span>}
                    <span className="mt-1 block text-[12px] text-muted">{ago(n.createdAt)}</span>
                  </span>
                  {!n.readAt && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accent" aria-label={t("New")} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {more && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => void older()} disabled={loading}>
            {loading ? t("Loading…") : t("Show older")}
          </Button>
        </div>
      )}
    </div>
  );
}

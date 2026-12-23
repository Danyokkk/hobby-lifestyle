"use client";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n-client";

const mod = () => (typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl");

/** Every keyboard shortcut on one sheet (Ctrl+/ or the command menu). Only modifier shortcuts, so typing never triggers one. */
export function ShortcutsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useT();
  const m = mod();
  const groups: [string, [string[], string][]][] = [
    [t("Everywhere"), [[[m, "K"], t("Search, commands and quick actions")], [[m, "J"], t("Open the coach")], [[m, "/"], t("Keyboard shortcuts")], [["Esc"], t("Close a window or panel")]]],
    [t("Adding a session"), [[["Enter"], t("Add it (“Guitar tomorrow 7pm 30 min”)")], [["Esc"], t("Clear the line")]]],
    [t("In the plan"), [[["Enter"], t("Open a session to change its day or time")], [["Alt", "↑ ↓"], t("Move a session 15 minutes")], [["Alt", "← →"], t("Move a session a day")]]],
    [t("In a session"), [[["Space"], t("Pause or resume the timer")]]],
    [t("Coach"), [[["Enter"], t("Send")], [["Shift", "Enter"], t("New line")]]],
  ];
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[90] bg-black/30 backdrop-blur-[2px]" />
        <D.Content className="fixed left-1/2 top-[12vh] z-[91] max-h-[76vh] w-[min(520px,calc(100vw-24px))] -translate-x-1/2 overflow-y-auto rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-float)]">
          <div className="flex items-center justify-between">
            <D.Title className="text-[18px] font-semibold text-ink">{t("Keyboard shortcuts")}</D.Title>
            <D.Close className="grid size-9 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("Close")}>
              <X className="size-4" />
            </D.Close>
          </div>
          <D.Description className="mt-1 text-[14px] text-muted">{t("Everything also works with a mouse or touch.")}</D.Description>
          {groups.map(([title, rows]) => (
            <section key={title} className="mt-5">
              <h3 className="text-[14px] font-medium text-muted">{title}</h3>
              <dl className="mt-2 divide-y divide-line">
                {rows.map(([keys, what]) => (
                  <div key={what} className="flex items-center justify-between gap-4 py-2.5 text-[14px]">
                    <dt className="text-body">{what}</dt>
                    <dd className="flex shrink-0 gap-1">
                      {keys.map((k) => (
                        <kbd key={k} className="min-w-7 rounded-md border border-line-strong bg-surface-2 px-1.5 py-0.5 text-center font-sans text-[12px] font-medium text-ink">
                          {k}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

"use client";
import * as React from "react";
import Link from "next/link";
import { DropdownMenu as DM } from "radix-ui";
import { Ellipsis, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/** A small list of actions. Without its own trigger it is the "…" button for things people rarely need. */
export function Menu({ label, trigger, children, guide }: { label: string; trigger?: React.ReactNode; children: React.ReactNode; guide?: string }) {
  return (
    <DM.Root>
      <DM.Trigger asChild>
        {trigger ?? (
          <Button variant="outline" size="icon" aria-label={label} title={label} data-guide={guide}>
            <Ellipsis />
          </Button>
        )}
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={8} className="z-[70] w-72 max-w-[calc(100vw-24px)] rounded-[20px] border border-line bg-surface p-1.5 shadow-[var(--shadow-float)]">
          {children}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

export function MenuItem({
  children,
  icon: Icon,
  id,
  href,
  download,
  danger,
  onSelect,
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  /** The name the coach's guides use for it. */
  id?: string;
  href?: string;
  download?: boolean;
  danger?: boolean;
  onSelect?: () => void;
}) {
  const inner = (
    <>
      <Icon className={cn("size-[18px] shrink-0", danger ? "text-red" : "text-muted")} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </>
  );
  const look = cn("flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-[14px] outline-none sm:h-10", danger ? "text-red data-[highlighted]:bg-red-bg" : "text-body data-[highlighted]:bg-wash data-[highlighted]:text-ink");
  if (href)
    return (
      <DM.Item asChild onSelect={onSelect} data-guide={id} className={look}>
        {download ? (
          <a href={href} download>
            {inner}
          </a>
        ) : (
          <Link href={href}>{inner}</Link>
        )}
      </DM.Item>
    );
  return (
    <DM.Item onSelect={onSelect} data-guide={id} className={look}>
      {inner}
    </DM.Item>
  );
}

export const MenuLine = () => <DM.Separator className="mx-1.5 my-1 h-px bg-line" />;

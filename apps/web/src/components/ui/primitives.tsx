"use client";
import * as React from "react";
import { Dialog as D, Switch as S, Tooltip as T } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ease } from "@/lib/motion";
import { useT } from "@/lib/i18n-client";

/* ------------------------------------------------------------ Inputs */

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full rounded-2xl border border-line-strong bg-surface px-4 text-[15px] text-ink outline-none transition-[border,box-shadow] duration-200 placeholder:text-faint focus:border-ink focus:shadow-[0_0_0_4px_var(--wash)] disabled:opacity-60",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "min-h-24 w-full resize-none rounded-2xl border border-line-strong bg-surface px-4 py-3 text-[15px] text-ink outline-none transition-[border,box-shadow] duration-200 placeholder:text-faint focus:border-ink focus:shadow-[0_0_0_4px_var(--wash)]",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-[13px] font-medium text-ink", className)} {...props} />;
}

/* ------------------------------------------------------------ Surfaces */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card p-5", className)} {...props} />;
}

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "accent" | "green" | "red" | "amber" | "ink";
}) {
  const tones = {
    neutral: "bg-wash text-body",
    accent: "bg-accent-wash text-accent-deep",
    green: "bg-green-bg text-green",
    red: "bg-red-bg text-red",
    amber: "bg-amber-bg text-amber",
    ink: "bg-ink text-on-ink",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium [&_svg]:size-3.5",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line-strong bg-surface-2 px-1 font-mono text-[11px] text-muted",
        className,
      )}
      {...props}
    />
  );
}

export function Empty({
  icon,
  title,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 rounded-[20px] border border-dashed border-line-strong px-6 py-12 text-center",
        className,
      )}
    >
      {icon && <div className="grid size-12 place-items-center rounded-2xl bg-wash text-ink">{icon}</div>}
      <p className="max-w-sm text-[15px] text-muted">{title}</p>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------ Switch */

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  label,
  guide,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
  guide?: string;
}) {
  return (
    <S.Root
      data-guide={guide}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label}
      className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors duration-200 data-[state=checked]:bg-accent disabled:opacity-50"
    >
      <S.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform duration-200 ease-[var(--spring)] data-[state=checked]:translate-x-[18px]" />
    </S.Root>
  );
}

/* ------------------------------------------------------------ Tooltip */

export function Tip({
  content,
  children,
  side = "top",
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
}) {
  return (
    <T.Provider delayDuration={250}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content
            side={side}
            sideOffset={8}
            className="z-[80] rounded-xl bg-ink px-2.5 py-1.5 text-[12px] font-medium text-on-ink shadow-[var(--shadow-float)]"
          >
            {content}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  );
}

/* ------------------------------------------------------------ Sheet / Dialog */

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  side = "right",
  className,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  side?: "right" | "center";
  className?: string;
}) {
  const t = useT();
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            </D.Overlay>
            <D.Content asChild forceMount aria-describedby={description ? undefined : undefined}>
              <motion.div
                className={cn(
                  "fixed z-[61] flex flex-col overflow-hidden border border-line bg-surface shadow-[var(--shadow-float)] outline-none",
                  side === "right"
                    ? "right-2 top-[max(0.5rem,env(safe-area-inset-top))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] w-[min(520px,calc(100vw-16px))] rounded-[24px]"
                    : "left-1/2 top-1/2 max-h-[min(88dvh,calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px))] w-[min(560px,calc(100vw-24px))] rounded-[24px]",
                  className,
                )}
                initial={side === "right" ? { x: 40, opacity: 0 } : { scale: 0.96, opacity: 0, y: "-48%", x: "-50%" }}
                animate={side === "right" ? { x: 0, opacity: 1 } : { scale: 1, opacity: 1, y: "-50%", x: "-50%" }}
                exit={side === "right" ? { x: 40, opacity: 0 } : { scale: 0.97, opacity: 0, y: "-48%", x: "-50%" }}
                transition={{ duration: 0.28, ease }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5">
                  <div className="min-w-0">
                    <D.Title className="break-words text-[19px] font-semibold tracking-[-0.02em] text-ink">{title}</D.Title>
                    {description ? (
                      <D.Description className="mt-0.5 text-[14px] text-muted">{description}</D.Description>
                    ) : (
                      <D.Description className="sr-only">{title}</D.Description>
                    )}
                  </div>
                  <D.Close aria-label={t("Close")} className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink">
                    <X className="size-[18px]" />
                  </D.Close>
                </div>
                {/* Never scroll sideways: one wide child must not shift the whole sheet out of view.
                    The centred sheet is placed by motion's x/y only: no Tailwind translate (it would add up). */}
                <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-6 py-5">{children}</div>
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}

/* ------------------------------------------------------------ Progress ring */

export function Ring({
  value,
  size = 56,
  stroke = 6,
  color = "var(--accent)",
  track = "var(--wash)",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 1.1, ease }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------ Segmented control */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  layoutId = "seg",
  fill = false,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
  layoutId?: string;
  /** Full width, every option the same size. */
  fill?: boolean;
}) {
  return (
    <div className={cn(fill ? "flex w-full" : "inline-flex", "rounded-full border border-line bg-surface-2 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "relative h-8 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors",
            fill && "h-10 flex-1 text-[14px]",
            value === o.value ? "text-on-ink" : "text-muted hover:text-ink",
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={layoutId}
              className="absolute inset-0 rounded-full bg-ink"
              transition={{ type: "spring", stiffness: 500, damping: 38 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ Avatar */

export function Avatar({
  name,
  image,
  color = "#EE6A35",
  size = 36,
}: {
  name: string;
  image?: string | null;
  color?: string;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  if (image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" width={size} height={size} className="rounded-full object-cover" />;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}
    >
      {initials || "?"}
    </span>
  );
}

"use client";
import * as React from "react";
import { motion, type Variants } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const variants: Record<string, Variants> = {
  bounce: { rest: { y: 0 }, hover: { y: [0, -4, 0, -2, 0], transition: { duration: 0.6 } } },
  wiggle: { rest: { rotate: 0 }, hover: { rotate: [0, -14, 12, -8, 6, 0], transition: { duration: 0.6 } } },
  spin: { rest: { rotate: 0 }, hover: { rotate: 180, transition: { duration: 0.5, ease: [0.22, 0.7, 0.2, 1] } } },
  pulse: { rest: { scale: 1 }, hover: { scale: [1, 1.22, 0.94, 1.08, 1], transition: { duration: 0.6 } } },
  rise: { rest: { y: 0, scaleY: 1 }, hover: { scaleY: [1, 1.25, 1], y: [0, -1, 0], transition: { duration: 0.5 } } },
  tilt: { rest: { rotate: 0 }, hover: { rotate: [0, -10, 0], y: [0, -2, 0], transition: { duration: 0.45 } } },
};

/**
 * A Lucide icon that plays a small, playful animation when its parent is hovered
 * (put `initial="rest" whileHover="hover"` on a motion parent, or use `self`).
 */
export function AnimatedIcon({
  icon: Icon,
  motion: kind = "bounce",
  className,
  self = false,
  strokeWidth = 1.9,
}: {
  icon: LucideIcon;
  motion?: keyof typeof variants;
  className?: string;
  self?: boolean;
  strokeWidth?: number;
}) {
  return (
    <motion.span
      className={cn("inline-grid place-items-center", className)}
      variants={variants[kind]}
      {...(self ? { initial: "rest", whileHover: "hover" } : {})}
    >
      <Icon strokeWidth={strokeWidth} className="size-[19px]" />
    </motion.span>
  );
}

/** An animated flame for streaks: flickers forever when lit. */
export function FlameIcon({ lit = true, size = 22 }: { lit?: boolean; size?: number }) {
  // A gradient id per flame: shared ids make every flame take the first one's colours.
  const id = `flame-${React.useId().replace(/:/g, "")}`;
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      animate={lit ? { scale: [1, 1.06, 0.98, 1.04, 1], rotate: [0, -2, 2, -1, 0] } : {}}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      style={{ originY: 1 }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={lit ? "#D9541E" : "#a3a3a3"} />
          <stop offset="0.6" stopColor={lit ? "#EE6A35" : "#c4c4c4"} />
          <stop offset="1" stopColor={lit ? "#FFC09F" : "#e5e5e5"} />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5c.6 3-1.6 4.6-3 6.3C7.4 10.7 6 12.6 6 15a6 6 0 0 0 12 0c0-2.3-1-4.3-2.3-5.8-.4 1.4-1.2 2.3-2.2 2.6.6-3.4-.4-6.6-1.5-9.3Z"
        fill={`url(#${id})`}
      />
      {lit && (
        <motion.path
          d="M12 13c.3 1.4-.8 2.2-1.4 3a2.4 2.4 0 0 0 4.8 0c0-1-.5-1.9-1.1-2.5-.2.6-.6 1-1 1.1.2-.6 0-1.1-1.3-1.6Z"
          fill="#FFF3EA"
          animate={{ opacity: [0.7, 1, 0.75] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      )}
    </motion.svg>
  );
}

/** A checkbox that draws its tick with a springy pop. */
export function CheckBurst({ checked, color = "var(--accent)", size = 26 }: { checked: boolean; color?: string; size?: number }) {
  return (
    <motion.span
      className="relative grid shrink-0 place-items-center rounded-full border-2"
      style={{ width: size, height: size, borderColor: checked ? color : "var(--line-heavy)", background: checked ? color : "transparent" }}
      animate={checked ? { scale: [1, 1.25, 0.92, 1] } : { scale: 1 }}
      transition={{ duration: 0.45 }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62}>
        <motion.path
          d="M5 12.5l4.5 4.5L19 7.5"
          fill="none"
          stroke="#fff"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: 0.35, ease: [0.22, 0.7, 0.2, 1] }}
        />
      </svg>
      {checked && (
        <motion.span
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ boxShadow: `0 0 0 0 ${color}` }}
          initial={{ boxShadow: `0 0 0 0 ${color}`, opacity: 0.7 }}
          animate={{ boxShadow: `0 0 0 12px ${color}`, opacity: 0 }}
          transition={{ duration: 0.6 }}
        />
      )}
    </motion.span>
  );
}

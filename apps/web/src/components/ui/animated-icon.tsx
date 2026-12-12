"use client";
import * as React from "react";
import { motion, type Variants, useReducedMotion } from "motion/react";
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

const noop = () => () => {};

/** An animated flame for streaks: flickers forever when lit. */
export function FlameIcon({ lit = true, size = 22 }: { lit?: boolean; size?: number }) {
  // A gradient id per flame: shared ids make every flame take the first one's colours.
  const id = `flame-${React.useId().replace(/:/g, "")}`;
  const calm = useReducedMotion();
  // The server cannot know the motion setting: render like the server until hydrated, then follow it.
  const hydrated = React.useSyncExternalStore(noop, () => true, () => false);
  const loop = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: "easeInOut" as const });
  const embers = lit && size >= 18 && !(hydrated && calm);
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="-2 -3 28 28"
      className="shrink-0 overflow-visible"
      style={{ originY: 1, filter: lit ? "drop-shadow(0 2px 6px rgb(238 106 53 / 45%))" : undefined }}
      animate={calm ? {} : lit ? { scaleY: [1, 1.07, 0.97, 1.05, 1], scaleX: [1, 0.97, 1.02, 0.98, 1], rotate: [0, -2.5, 2, -1.5, 0] } : { scaleY: [1, 1.03, 1], rotate: [0, -1, 0] }}
      transition={loop(lit ? 1.4 : 3)}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={lit ? "#D9541E" : "#a3a3a3"} />
          <stop offset="0.6" stopColor={lit ? "#EE6A35" : "#c4c4c4"} />
          <stop offset="1" stopColor={lit ? "#FFC09F" : "#e5e5e5"} />
        </linearGradient>
      </defs>
      {/* Outer flame */}
      <path
        d="M12 2.5c.6 3-1.6 4.6-3 6.3C7.4 10.7 6 12.6 6 15a6 6 0 0 0 12 0c0-2.3-1-4.3-2.3-5.8-.4 1.4-1.2 2.3-2.2 2.6.6-3.4-.4-6.6-1.5-9.3Z"
        fill={`url(#${id})`}
      />
      {lit && (
        <>
          {/* Middle tongue, flickering out of step with the outer flame */}
          <motion.path
            d="M12.2 7.5c.2 2-1.2 3.1-2.1 4.3-.8 1-1.5 2.1-1.5 3.4a3.6 3.6 0 0 0 7.2 0c0-1.4-.6-2.6-1.4-3.5-.3.9-.8 1.4-1.3 1.6.4-2.1-.2-4.1-.9-5.8Z"
            fill="#FF9A62"
            style={{ originX: 0.5, originY: 1 }}
            animate={calm ? {} : { scaleY: [1, 1.12, 0.94, 1.08, 1], x: [0, 0.4, -0.3, 0.2, 0] }}
            transition={loop(1.1, 0.2)}
          />
          {/* Bright core */}
          <motion.path
            d="M12 13c.3 1.4-.8 2.2-1.4 3a2.4 2.4 0 0 0 4.8 0c0-1-.5-1.9-1.1-2.5-.2.6-.6 1-1 1.1.2-.6 0-1.1-1.3-1.6Z"
            fill="#FFF3EA"
            style={{ originX: 0.5, originY: 1 }}
            animate={calm ? {} : { opacity: [0.75, 1, 0.8], scale: [1, 1.1, 1] }}
            transition={loop(0.9)}
          />
        </>
      )}
      {embers &&
        [0, 1, 2].map((i) => (
          <motion.circle
            key={i}
            r={0.7 - i * 0.12}
            fill="#FFB487"
            initial={{ cx: 12, cy: 6, opacity: 0 }}
            animate={{ cy: [6, -2.5], cx: [12 + (i - 1) * 1.2, 12 + (i - 1) * 3], opacity: [0, 1, 0] }}
            transition={{ duration: 1.6, delay: i * 0.55, repeat: Infinity, ease: "easeOut" }}
          />
        ))}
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

"use client";
import * as React from "react";
import { motion } from "motion/react";

/** The Hobby Lifestyle mark: an orange orb with a tick, inside a black squircle. The tick draws itself. */
export function Logo({ size = 30, animate = true }: { size?: number; animate?: boolean }) {
  // Each logo needs its own gradient id: a hidden copy (the desktop sidebar on a phone) would hide the orb.
  const id = `logo-orb-${React.useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <radialGradient id={id} cx="30%" cy="25%" r="80%">
          <stop offset="0" stopColor="#ffd2bd" />
          <stop offset=".45" stopColor="#ee6a35" />
          <stop offset="1" stopColor="#9c3712" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="var(--ink)" />
      <motion.circle
        cx="32"
        cy="32"
        r="17"
        fill={`url(#${id})`}
        initial={animate ? { scale: 0.6, opacity: 0 } : false}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        style={{ originX: "50%", originY: "50%" }}
      />
      <motion.path
        d="M24 33.5l5.5 5.5L41 27"
        fill="none"
        stroke="#fff"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animate ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.25, duration: 0.5, ease: [0.22, 0.7, 0.2, 1] }}
      />
    </svg>
  );
}

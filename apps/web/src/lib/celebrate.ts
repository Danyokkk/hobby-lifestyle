"use client";
import confetti from "canvas-confetti";
import { toast } from "sonner";

const COLORS = ["#EE6A35", "#FFB38F", "#111111", "#ffffff", "#D9541E"];

// Confetti is a reward, so it stays rare and small: one short burst, never two within a few seconds.
let lastAt = 0;
function allowed() {
  if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const now = Date.now();
  if (now - lastAt < 4000) return false;
  lastAt = now;
  return true;
}

/** A small confetti burst from a point (or the middle of the screen). */
export function burst(origin?: { x: number; y: number }, power = 1) {
  if (!allowed()) return;
  confetti({
    particleCount: Math.round(36 * power),
    spread: 60,
    startVelocity: 30,
    ticks: 140,
    origin: origin ?? { x: 0.5, y: 0.6 },
    colors: COLORS,
    scalar: 0.85,
    disableForReducedMotion: true,
  });
}

/** For the big moments (a plan built, a lesson finished): one burst from each side, about 80 pieces in all. */
export function bigCelebration() {
  if (!allowed()) return;
  const common = { particleCount: 40, spread: 55, startVelocity: 42, ticks: 160, colors: COLORS, scalar: 0.9, disableForReducedMotion: true };
  confetti({ ...common, angle: 60, origin: { x: 0, y: 0.75 } });
  confetti({ ...common, angle: 120, origin: { x: 1, y: 0.75 } });
}

/** The reward for finishing something, with an Undo when the action can be taken back. */
export function rewardToast(
  t: (text: string, vars?: Record<string, string | number>) => string,
  reward: { points: number; levelUp?: boolean; level?: number } | null | undefined,
  label?: string,
  undo?: { label: string; run: () => void },
) {
  if (!reward) return;
  const action = undo ? { action: { label: undo.label, onClick: undo.run } } : {};
  if (reward.levelUp) {
    bigCelebration();
    toast(t("Level {n}", { n: reward.level ?? 0 }), { description: t("A new level. Well done, keep going."), ...action });
  } else {
    toast(`+${reward.points} XP`, { description: label, ...action });
  }
}

export function originOf(el: Element | null) {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
}

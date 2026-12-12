"use client";
import confetti from "canvas-confetti";
import { toast } from "sonner";

const COLORS = ["#EE6A35", "#FFB38F", "#111111", "#ffffff", "#D9541E"];

/** Confetti burst from a point (or the middle of the screen). */
export function burst(origin?: { x: number; y: number }, power = 1) {
  if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  confetti({
    particleCount: Math.round(70 * power),
    spread: 70,
    startVelocity: 38,
    ticks: 200,
    origin: origin ?? { x: 0.5, y: 0.6 },
    colors: COLORS,
    scalar: 0.9,
    disableForReducedMotion: true,
  });
}

export function bigCelebration() {
  const end = Date.now() + 900;
  (function frame() {
    confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: COLORS });
    confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: COLORS });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

/** The reward for finishing something, with an Undo when the action can be taken back. */
export function rewardToast(
  reward: { points: number; levelUp?: boolean; level?: number } | null | undefined,
  label?: string,
  undo?: { label: string; run: () => void },
) {
  if (!reward) return;
  const action = undo ? { action: { label: undo.label, onClick: undo.run } } : {};
  if (reward.levelUp) {
    bigCelebration();
    toast(`Level ${reward.level}!`, { description: "You levelled up. Keep the streak alive.", ...action });
  } else {
    toast(`+${reward.points} XP`, { description: label, ...action });
  }
}

export function originOf(el: Element | null) {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
}

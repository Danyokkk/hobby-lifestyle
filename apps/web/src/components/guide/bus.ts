"use client";
import { goToHash } from "@/lib/hash";
/* The assistant's hands on the page: step-by-step spotlights and the New goal autopilot. */

export type GuideStep = { path?: string; target: string; text: string };
export type WizardFill = { hobby: string; target: string; level: string; weeks: number; minutes: number; perWeek: number; build: boolean };

/** Guide the person through real clicks: an orange spotlight on each target, the next one after they click it. */
export function startGuide(steps: GuideStep[]) {
  window.dispatchEvent(new CustomEvent("hobby:guide", { detail: { steps } }));
}

/** Highlight one element for a moment while the app works on its own (autopilot). null clears it. */
export function spotlight(target: string | HTMLElement | null, text?: string) {
  window.dispatchEvent(new CustomEvent("hobby:spotlight", { detail: { target, text } }));
}

let pendingFill: WizardFill | null = null;
/** The New goal form picks this up (now, or when it opens) and fills itself in. */
export function queueWizardFill(fill: WizardFill) {
  pendingFill = fill;
  window.dispatchEvent(new CustomEvent("hobby:wizard-fill"));
}
export function takeWizardFill(): WizardFill | null {
  const f = pendingFill;
  pendingFill = null;
  return f;
}

/** Things inside a menu: point at the button that opens it first. */
const INSIDE: Record<string, string> = {
  "nav-connections": "user-menu",
  "nav-settings": "user-menu",
  search: "user-menu",
  "goal-archive": "goal-more",
  "goal-delete": "goal-more",
  "export-ics": "plan-more",
  "nav-habits": "nav-stats",
};
/** Settings shows one group at a time: which group a setting is in. */
const SETTINGS_GROUP: Record<string, string> = {
  "settings-language": "you",
  "settings-free-time": "time",
  "settings-app": "notifications",
  "settings-reminders": "notifications",
  "settings-install": "notifications",
  "settings-notifications": "notifications",
  "settings-privacy": "privacy",
  "settings-passkey": "signin",
};

const named = (name: string) => {
  const n = CSS.escape(name);
  const all = [...document.querySelectorAll<HTMLElement>(`[data-ai-id="${n}"], [data-guide="${n}"], [data-tour="${n}"]`)];
  return all.find((el) => el.getClientRects().length > 0) ?? null;
};

/**
 * The first visible element named data-ai-id="x" (or the older data-guide="x" and data-tour="x"). When it sits in
 * a closed menu this is the button that opens the menu; in Settings, its group opens by itself.
 */
export function findGuideTarget(name: string): HTMLElement | null {
  const el = named(name);
  if (el) return el;
  const group = SETTINGS_GROUP[name];
  if (group && window.location.pathname === "/settings" && window.location.hash !== `#${group}`) goToHash(group);
  return INSIDE[name] ? named(INSIDE[name]) : null;
}

/** False while the guide points at a menu button and not yet at the thing itself. */
export const isGuideTarget = (el: HTMLElement, name: string) => [el.dataset.aiId, el.dataset.guide, el.dataset.tour].includes(name) || !INSIDE[name];

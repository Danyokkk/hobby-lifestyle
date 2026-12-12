"use client";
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

/** The first visible element named data-ai-id="x" (or the older data-guide="x" and data-tour="x"). */
export function findGuideTarget(name: string): HTMLElement | null {
  const n = CSS.escape(name);
  const all = [...document.querySelectorAll<HTMLElement>(`[data-ai-id="${n}"], [data-guide="${n}"], [data-tour="${n}"]`)];
  return all.find((el) => el.getClientRects().length > 0) ?? null;
}

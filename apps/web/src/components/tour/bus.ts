"use client";
/** Starts a guided tour (live tutorial) by name, from the assistant, the palette or a button. */
export function startTour(name: string) {
  window.dispatchEvent(new CustomEvent("hobby:tour", { detail: { name } }));
}

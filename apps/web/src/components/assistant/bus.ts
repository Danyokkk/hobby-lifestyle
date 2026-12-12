"use client";
/** Opens the assistant from anywhere (command palette, buttons, tours), optionally with a question, or straight into Talk mode. */
export function openAssistant(prompt?: string, opts: { voice?: boolean; talk?: boolean } = {}) {
  window.dispatchEvent(new CustomEvent("hobby:assistant", { detail: { prompt, ...opts } }));
}

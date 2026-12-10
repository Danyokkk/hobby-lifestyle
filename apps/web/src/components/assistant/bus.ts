"use client";
/** Opens the assistant from anywhere (command palette, buttons, tours), optionally with a question. */
export function openAssistant(prompt?: string, opts: { voice?: boolean } = {}) {
  window.dispatchEvent(new CustomEvent("hobby:assistant", { detail: { prompt, ...opts } }));
}

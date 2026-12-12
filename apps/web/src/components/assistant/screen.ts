"use client";

/**
 * What the coach can point at right now: visible elements tagged data-ai-id (or the older data-guide and
 * data-tour names), with a short label. The server checks every id again before using it.
 */
export function collectScreen(max = 40): { id: string; label: string }[] {
  if (typeof document === "undefined") return [];
  const out: { id: string; label: string; top: number }[] = [];
  const seen = new Set<string>();
  const vh = window.innerHeight;
  for (const el of document.querySelectorAll<HTMLElement>("[data-ai-id], [data-guide], [data-tour]")) {
    const id = el.dataset.aiId || el.dataset.guide || el.dataset.tour || "";
    if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(id) || seen.has(id)) continue;
    if (el.closest("[data-coach-panel]")) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    seen.add(id);
    const label = (el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || "").split("\n")[0]!.trim().slice(0, 40);
    out.push({ id, label, top: r.top < 0 || r.top > vh ? 10_000 + Math.abs(r.top) : r.top });
  }
  return out
    .sort((a, b) => a.top - b.top)
    .slice(0, max)
    .map(({ id, label }) => ({ id, label }));
}

/**
 * A page whose code file failed to load (a network blip, or a tab left open across a deploy, whose
 * old files are gone) cannot recover on its own. Reload it once; never twice within 30 seconds.
 */
const KEY = "hl.chunk-reload";
const CHUNK = /ChunkLoadError|Loading chunk|Failed to load chunk|Importing a module script failed|dynamically imported module/i;

export function isChunkError(e: unknown): boolean {
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? "");
  return CHUNK.test(text);
}

export function reloadForChunkError(e: unknown): boolean {
  if (typeof window === "undefined" || !isChunkError(e)) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

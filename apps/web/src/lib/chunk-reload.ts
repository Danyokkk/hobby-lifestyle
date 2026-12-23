/**
 * A page whose code file failed to load (a network blip, or a tab left open across a deploy, whose
 * old files are gone) cannot recover on its own. Reload it once; never twice within 30 seconds.
 *
 * Except when the person is on their way to another page: Safari cancels the files still loading at that moment
 * and reports them as failed. Reloading then would cancel their tap and put them back on the page they left.
 */
const KEY = "hl.chunk-reload";
const CHUNK = /ChunkLoadError|Loading chunk|Failed to load chunk|Importing a module script failed|dynamically imported module/i;
/** Long enough for the next page to take over when the browser gives no sign that one is coming (older Safari). */
const WAIT = 1500;
/** Still here this long after setting off: the next page never came, so this one does need its reload. */
const GAVE_UP = 15_000;

let leftAt = 0;
let pending = false;

if (typeof window !== "undefined") {
  const leaving = () => {
    leftAt = Date.now();
  };
  window.addEventListener("beforeunload", leaving);
  window.addEventListener("pagehide", leaving);
  // Says so as soon as a real page load starts; moves inside the app keep the same document.
  (window as { navigation?: EventTarget }).navigation?.addEventListener("navigate", (e) => {
    if ((e as Event & { destination?: { sameDocument?: boolean } }).destination?.sameDocument === false) leaving();
  });
}

export function isChunkError(e: unknown): boolean {
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? "");
  return CHUNK.test(text);
}

/** Whether this error is one that a reload (not done a moment ago) is expected to fix. */
export function reloadCanFix(e: unknown): boolean {
  if (typeof window === "undefined" || !isChunkError(e)) return false;
  try {
    return Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) >= 30_000;
  } catch {
    return false;
  }
}

export function reloadForChunkError(e: unknown): boolean {
  if (pending) return isChunkError(e);
  if (!reloadCanFix(e)) return false;
  pending = true;
  const attempt = () => {
    if (leftAt && Date.now() - leftAt < GAVE_UP) return void setTimeout(attempt, WAIT);
    try {
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  };
  setTimeout(attempt, WAIT);
  return true;
}

/**
 * The part of a page that is open, kept in its address ("/settings#privacy"). Changed through the history API, which
 * the router follows. A plain "#…" link does not tell the router, so the next save would put the old address back.
 */
export function goToHash(name: string) {
  window.history.pushState(null, "", `#${name}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** For useSyncExternalStore: called on every change of the address, the router's own included. */
export function onHash(changed: () => void) {
  const nav = (window as { navigation?: EventTarget }).navigation;
  window.addEventListener("hashchange", changed);
  window.addEventListener("popstate", changed);
  nav?.addEventListener("currententrychange", changed);
  return () => {
    window.removeEventListener("hashchange", changed);
    window.removeEventListener("popstate", changed);
    nav?.removeEventListener("currententrychange", changed);
  };
}

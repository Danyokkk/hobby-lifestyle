/** Signing out or deleting the account: forget the pages kept for offline use (Today, lessons) and unsent offline lessons. */
export function forgetDevice() {
  navigator.serviceWorker?.controller?.postMessage({ type: "clear-pages" });
  localStorage.removeItem("hl.pending");
  // The next person here gets the welcome tour; this account remembers that it saw it.
  localStorage.removeItem("hl.tour.app");
}

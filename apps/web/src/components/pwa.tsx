"use client";
import * as React from "react";
import { reloadForChunkError } from "@/lib/chunk-reload";

/* Install as an app, and lesson reminders (Web Push), shared by Settings and the notification bell. */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const store = {
  install: null as InstallEvent | null,
  installed: false,
  push: "unknown" as "unknown" | "unsupported" | "off" | "on" | "denied",
  listeners: new Set<() => void>(),
};
const emit = () => store.listeners.forEach((l) => l());
const subscribeStore = (l: () => void) => {
  store.listeners.add(l);
  return () => store.listeners.delete(l);
};

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function readPushState() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    store.push = "unsupported";
  } else if (Notification.permission === "denied") {
    store.push = "denied";
  } else {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    store.push = sub && Notification.permission === "granted" ? "on" : "off";
  }
  emit();
}

/** Registers the service worker once, and listens for the browser's install offer. */
export function PwaRegister() {
  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      store.push = "unsupported";
      emit();
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => readPushState())
      .catch(() => {});
    const onPrompt = (e: Event) => {
      e.preventDefault();
      store.install = e as InstallEvent;
      emit();
    };
    const onInstalled = () => {
      store.install = null;
      store.installed = true;
      emit();
    };
    // A code file that failed to load (network blip, or a tab left open across a deploy): reload once.
    const onError = (e: ErrorEvent) => void reloadForChunkError(e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => void reloadForChunkError(e.reason);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}

const standaloneNow = () =>
  typeof window !== "undefined" && (matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const iosNow = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

export function usePwa() {
  const snap = React.useSyncExternalStore(
    subscribeStore,
    () => `${store.install ? 1 : 0}${store.installed ? 1 : 0}${store.push}`,
    () => "00unknown",
  );
  const standalone = React.useSyncExternalStore(subscribeStore, standaloneNow, () => false);
  const ios = React.useSyncExternalStore(subscribeStore, iosNow, () => false);
  void snap;
  const [busy, setBusy] = React.useState(false);

  const install = async () => {
    const e = store.install;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    store.install = null;
    if (outcome === "accepted") store.installed = true;
    emit();
    return outcome === "accepted";
  };

  /** Asks for permission, subscribes this device and sends a test. Returns an error to show, or "". */
  const enablePush = async (): Promise<string> => {
    setBusy(true);
    try {
      if (store.push === "unsupported") return ios && !standalone ? "ios-install" : "unsupported";
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        await readPushState();
        return "denied";
      }
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = (await (await fetch("/api/push")).json()) as { publicKey: string };
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(publicKey) }));
      const res = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), test: true }) });
      if (!res.ok) return "failed";
      await readPushState();
      return "";
    } catch {
      return "failed";
    } finally {
      setBusy(false);
    }
  };

  const disablePush = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      await readPushState();
    } finally {
      setBusy(false);
    }
  };

  return {
    canInstall: Boolean(store.install),
    installed: store.installed || standalone,
    standalone,
    ios,
    push: store.push,
    busy,
    install,
    enablePush,
    disablePush,
  };
}

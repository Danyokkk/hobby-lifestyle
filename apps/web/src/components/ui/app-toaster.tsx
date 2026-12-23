"use client";
import * as React from "react";
import { Toaster } from "sonner";

function onLangChange(notify: () => void) {
  const watch = new MutationObserver(notify);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => watch.disconnect();
}

/** Short messages at the bottom. It sits outside every page, so it reads the language the page has set. */
export function AppToaster() {
  const lang = React.useSyncExternalStore(onLangChange, () => document.documentElement.lang, () => "en");
  return (
    // Phones and tablets: above the tab bar (and Talk mode's buttons), clear of the iPhone home indicator.
    <Toaster
      position="bottom-center"
      containerAriaLabel={lang === "ru" ? "Уведомления" : "Notifications"}
      offset={{ bottom: "var(--toast-bottom)" }}
      mobileOffset={{ bottom: "var(--toast-bottom)" }}
      toastOptions={{
        className: "!rounded-2xl !border !border-line !bg-surface !text-ink !shadow-[var(--shadow-float)] !font-sans",
      }}
    />
  );
}

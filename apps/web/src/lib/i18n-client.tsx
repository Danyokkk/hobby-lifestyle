"use client";
import * as React from "react";
import { translate, type Lang } from "./i18n";

const LangContext = React.createContext<Lang>("en");

/** The interface language, from the profile (Settings → Look and language). */
export function LangProvider({ lang, children }: { lang: string; children: React.ReactNode }) {
  // Screen readers and browser translation go by the page's language, which the server renders as English.
  React.useEffect(() => {
    document.documentElement.lang = lang === "ru" ? "ru" : "en";
    return () => {
      document.documentElement.lang = "en";
    };
  }, [lang]);
  return <LangContext.Provider value={lang === "ru" ? "ru" : "en"}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return React.useContext(LangContext);
}

/** t("English text", { n: 3 }): the text in the interface language. */
export function useT() {
  const lang = useLang();
  return React.useCallback((text: string, vars?: Record<string, string | number>) => translate(text, lang, vars), [lang]);
}

/** Locale for dates and numbers in the interface language. */
export function useLocale() {
  return useLang() === "ru" ? "ru-RU" : "en-GB";
}

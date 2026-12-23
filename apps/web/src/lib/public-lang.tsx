"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "./i18n";
import { PUBLIC_RU } from "./i18n-public";
import { rememberLang } from "./visitor-lang";

/**
 * English and Russian on the pages people see before they have an account (home, sign-in). They have a small
 * dictionary of their own: the app's is 25 KB, and these pages should open fast on a phone.
 */
type PublicLang = { lang: Lang; setLang: (lang: Lang) => void };
const Context = React.createContext<PublicLang>({ lang: "en", setLang: () => {} });

export function PublicLangProvider({ lang: initial, children }: { lang: Lang; children: React.ReactNode }) {
  const router = useRouter();
  const [lang, set] = React.useState<Lang>(initial);
  // Screen readers and browser translation go by the page's language, which the server renders as English.
  React.useEffect(() => {
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [lang]);
  const setLang = React.useCallback(
    (next: Lang) => {
      set(next); // at once, and what was typed into the form stays
      rememberLang(next);
      // A language in the address would win again after a reload. Other addresses stay untouched: an AI app's
      // sign-in request is signed.
      const url = new URL(location.href);
      if (url.searchParams.has("lang")) {
        url.searchParams.delete("lang");
        history.replaceState(null, "", url);
      }
      router.refresh(); // the tab's title, and pages already fetched in the other language
    },
    [router],
  );
  const value = React.useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function usePublicLang() {
  return React.useContext(Context);
}

/** t("English text"): the text in the visitor's language. Unknown text stays English. */
export function usePublicT() {
  const { lang } = usePublicLang();
  return React.useCallback((text: string) => (lang === "ru" ? (PUBLIC_RU[text] ?? text) : text), [lang]);
}

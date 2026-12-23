"use client";
import * as React from "react";
import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { useClientValue } from "@/lib/hooks";

/**
 * The two pages nobody wants to see. They show up outside the app's own layout, so the language comes from the
 * browser: the one picked by hand, else its own. The few words live here, so no page has to load the dictionary.
 */
const WORDS = {
  en: {
    loading: "Loading",
    lost: "This page does not exist",
    lostWhy: "The link may be old or mistyped. Your plan and progress are safe.",
    today: "Go to Today",
    home: "Home page",
    crash: "Something went wrong",
    crashWhy: "Nothing is lost. Try again, and if it keeps happening, reload the page.",
    again: "Try again",
    reload: "Reload",
    ref: "Reference",
  },
  ru: {
    loading: "Загрузка",
    lost: "Такой страницы нет",
    lostWhy: "Возможно, ссылка устарела или в ней опечатка. Ваш план и прогресс в сохранности.",
    today: "Открыть «Сегодня»",
    home: "На главную",
    crash: "Что-то пошло не так",
    crashWhy: "Ничего не потеряно. Попробуйте ещё раз, а если не поможет, обновите страницу.",
    again: "Попробовать снова",
    reload: "Обновить",
    ref: "Код",
  },
};

function browserWords(): "en" | "ru" {
  const picked = document.cookie.match(/(?:^|;\s*)lang=(en|ru)/)?.[1];
  const own = navigator.languages.map((l) => l.slice(0, 2).toLowerCase()).find((l) => l === "ru" || l === "en");
  return (picked ?? own) === "ru" ? "ru" : "en";
}
const useWords = () => WORDS[useClientValue(browserWords, "en")];

const first = "inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 font-medium text-on-ink";
const second = "inline-flex h-12 items-center justify-center rounded-full border border-line px-6 font-medium text-ink";

function Page({ title, why, small, children }: { title: string; why: string; small?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-6 py-10 text-center">
      <div>
        <div className="mx-auto w-fit">
          <Logo size={56} animate={false} />
        </div>
        <h1 className="display mt-8 text-balance">{title}</h1>
        <p className="mx-auto mt-5 max-w-md text-[17px] leading-relaxed text-muted">{why}</p>
        {small && <p className="mt-3 font-mono text-[12px] text-muted">{small}</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-2.5">{children}</div>
      </div>
    </main>
  );
}

export function LostPage() {
  const w = useWords();
  return (
    <Page title={w.lost} why={w.lostWhy}>
      <Link href="/today" className={first}>
        {w.today}
      </Link>
      <Link href="/" className={second}>
        {w.home}
      </Link>
    </Page>
  );
}

export function CrashPage({ reference, onRetry }: { reference?: string; onRetry: () => void }) {
  const w = useWords();
  return (
    <Page title={w.crash} why={w.crashWhy} small={reference && `${w.ref} ${reference}`}>
      <button type="button" onClick={onRetry} className={first}>
        {w.again}
      </button>
      <button type="button" onClick={() => window.location.reload()} className={second}>
        {w.reload}
      </button>
    </Page>
  );
}

/** While a page heals itself after an update: the logo, nothing alarming. */
export function HealingPage() {
  const w = useWords();
  return (
    <main className="grid min-h-dvh place-items-center bg-surface" role="status" aria-label={w.loading}>
      <Logo size={56} />
    </main>
  );
}

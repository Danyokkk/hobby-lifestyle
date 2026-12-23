"use client";
import { Globe } from "lucide-react";
import { usePublicLang } from "@/lib/public-lang";
import { cn } from "@/lib/utils";

/** Switches the home and sign-in pages to the other language. It is named in that language, so its readers know it. */
export function LangSwitch({ className, short = false }: { className?: string; short?: boolean }) {
  const { lang, setLang } = usePublicLang();
  const other = lang === "ru" ? ({ lang: "en", name: "English", code: "EN" } as const) : ({ lang: "ru", name: "Русский", code: "RU" } as const);
  return (
    <button
      type="button"
      lang={other.lang}
      onClick={() => setLang(other.lang)}
      className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-muted transition hover:bg-wash hover:text-ink", className)}
    >
      <Globe className="size-4" aria-hidden />
      {short ? (
        <>
          <span className="sm:hidden">
            {other.code}
            <span className="sr-only"> {other.name}</span>
          </span>
          <span className="hidden sm:inline">{other.name}</span>
        </>
      ) : (
        other.name
      )}
    </button>
  );
}

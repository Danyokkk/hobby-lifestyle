import type { Lang } from "./i18n";

/**
 * The language of someone who has no account yet: what they picked on the page (kept in a cookie), else the first
 * of our languages in their browser's own list, else English. New accounts and demos start in it too.
 */
type HeaderList = Pick<Headers, "get">;

export function asLang(value: unknown): Lang | null {
  return value === "ru" || value === "en" ? value : null;
}

/** Picked by hand on the home page, the sign-in page or in Settings. */
export function pickedLang(h: HeaderList): Lang | null {
  const found = (h.get("cookie") ?? "").match(/(?:^|;\s*)lang=([^;]*)/);
  return asLang(found?.[1]);
}

/** "uk,ru;q=0.8,en;q=0.5" is ru: the browser lists languages with how much the person wants each. */
export function browserLang(h: HeaderList): Lang {
  const wanted = (h.get("accept-language") ?? "")
    .split(",")
    .map((part, order) => {
      const [tag = "", ...params] = part.trim().toLowerCase().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { lang: asLang(tag.split("-")[0]), weight: Number.isFinite(weight) ? weight : 0, order };
    })
    .filter((x) => x.lang && x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.order - b.order);
  return wanted[0]?.lang ?? "en";
}

export function visitorLang(h: HeaderList): Lang {
  return pickedLang(h) ?? browserLang(h);
}

/** In the browser: keep a language picked by hand for a year. (layout.tsx does the same for /?lang=ru.) */
export function rememberLang(lang: Lang) {
  document.cookie = `lang=${lang};path=/;max-age=31536000;samesite=lax`;
}

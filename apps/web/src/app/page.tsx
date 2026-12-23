import type { Metadata } from "next";
import { headers } from "next/headers";
import { BRAND } from "@hobby/config";
import { currentProfile, currentUser } from "@/lib/session";
import { Landing } from "@/components/landing/landing";
import { PUBLIC_RU } from "@/lib/i18n-public";
import { SHARE } from "@/lib/share";
import { asLang, browserLang, pickedLang } from "@/lib/visitor-lang";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ lang?: string | string[] }> };

/**
 * The language in the address first (/?lang=ru, for sharing and for search engines), then one picked by hand,
 * then the account's, then the browser's.
 */
async function pageLang(searchParams: Props["searchParams"]) {
  const h = await headers();
  const known = asLang((await searchParams).lang) ?? pickedLang(h);
  if (known) return known;
  const user = await currentUser().catch(() => null);
  const own = user && (await currentProfile(user.id).catch(() => null));
  return asLang(own?.lang) ?? browserLang(h);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const ru = (await pageLang(searchParams)) === "ru";
  const say = (text: string) => (ru ? (PUBLIC_RU[text] ?? text) : text);
  const title = say(`${BRAND.name}: learn any hobby with an AI coach`);
  const description = say(BRAND.tagline);
  const url = ru ? "/?lang=ru" : "/";
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: { en: "/", ru: "/?lang=ru", "x-default": "/" } },
    openGraph: { title: ru ? title : BRAND.name, description, url, siteName: BRAND.name, type: "website", locale: ru ? "ru_RU" : "en_GB", images: [SHARE] },
    twitter: { card: "summary_large_image", title: ru ? title : BRAND.name, description, images: [SHARE] },
  };
}

export default async function Home({ searchParams }: Props) {
  const [lang, user] = await Promise.all([pageLang(searchParams), currentUser().catch(() => null)]);
  return <Landing signedIn={Boolean(user)} lang={lang} />;
}

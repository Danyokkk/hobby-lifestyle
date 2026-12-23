import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { translate } from "./i18n";
import { currentProfile, currentUser } from "./session";
import { visitorLang } from "./visitor-lang";

/** The name in the browser's tab, in the person's own language: `export const generateMetadata = pageTitle("Today")`. */
export const pageTitle = (title: string) => async (): Promise<Metadata> => {
  const user = await currentUser();
  const lang = user ? (await currentProfile(user.id)).lang : visitorLang(await headers());
  return { title: translate(title, lang) };
};

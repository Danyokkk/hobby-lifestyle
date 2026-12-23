import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { features } from "@hobby/config/env";
import { PUBLIC_RU } from "@/lib/i18n-public";
import { currentUser } from "@/lib/session";
import { visitorLang } from "@/lib/visitor-lang";
import { LoginView } from "./login-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: visitorLang(await headers()) === "ru" ? PUBLIC_RU["Sign in"] : "Sign in" };
}
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; error?: string | string[]; client_id?: string; sig?: string }> }) {
  const sp = await searchParams;
  const u = await currentUser();
  // An AI app's "Connect" flow (signed OAuth request): stay here, signing in continues that flow.
  const oauth = Boolean(sp.client_id && sp.sig);
  if (u && !u.isDemo && !oauth) redirect("/today");
  return <LoginView lang={visitorLang(await headers())} google={features.google()} initialMode={sp.mode === "signup" ? "signup" : "signin"} error={[sp.error ?? ""].flat().join(" ")} />;
}

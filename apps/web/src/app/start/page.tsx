import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { visitorLang } from "@/lib/visitor-lang";
import { StartView } from "./start-view";

export async function generateMetadata(): Promise<Metadata> {
  const ru = visitorLang(await headers()) === "ru";
  return {
    title: ru ? "Составить план" : "Build your plan",
    description: ru ? "Три вопроса, и вы увидите первую неделю своего хобби. Без регистрации." : "Three questions, and you see the first week of your hobby. No account needed.",
  };
}
export const dynamic = "force-dynamic";

/** The first visit: the plan before the account. */
export default async function StartPage() {
  const u = await currentUser();
  if (u && !u.isDemo) redirect("/new");
  return <StartView lang={visitorLang(await headers())} />;
}

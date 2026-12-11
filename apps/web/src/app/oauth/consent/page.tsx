import { redirect } from "next/navigation";
import { currentProfile, currentUser } from "@/lib/session";
import { LangProvider } from "@/lib/i18n-client";
import { shownEmail } from "@/lib/utils";
import { ConsentView } from "./consent-view";

export const metadata = { title: "Allow access" };
export const dynamic = "force-dynamic";

/** An AI app (ChatGPT, Claude, Cursor…) asks to use the person's Hobby Lifestyle through MCP. */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await currentUser();
  if (!u) redirect(`/login?${new URLSearchParams(sp).toString()}`);
  const profile = await currentProfile(u.id);
  return (
    <LangProvider lang={profile.lang}>
      <ConsentView clientId={sp.client_id ?? ""} scope={sp.scope ?? ""} who={{ name: u.name, email: shownEmail(u.email) }} />
    </LangProvider>
  );
}

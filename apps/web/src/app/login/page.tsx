import { redirect } from "next/navigation";
import { features } from "@hobby/config/env";
import { currentUser } from "@/lib/session";
import { LoginView } from "./login-view";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; error?: string | string[]; client_id?: string; sig?: string }> }) {
  const sp = await searchParams;
  const u = await currentUser();
  // An AI app's "Connect" flow (signed OAuth request): stay here, signing in continues that flow.
  const oauth = Boolean(sp.client_id && sp.sig);
  if (u && !u.isDemo && !oauth) redirect("/today");
  return <LoginView google={features.google()} initialMode={sp.mode === "signup" ? "signup" : "signin"} error={[sp.error ?? ""].flat().join(" ")} />;
}

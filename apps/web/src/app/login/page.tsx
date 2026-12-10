import { redirect } from "next/navigation";
import { features } from "@hobby/config/env";
import { currentUser } from "@/lib/session";
import { LoginView } from "./login-view";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; error?: string }> }) {
  const sp = await searchParams;
  const u = await currentUser();
  if (u && !u.isDemo) redirect("/today");
  return <LoginView google={features.google()} initialMode={sp.mode === "signup" ? "signup" : "signin"} error={sp.error ?? ""} />;
}

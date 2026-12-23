import { env, features } from "@hobby/config/env";
import { requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { connectedApps, listTokens } from "@/server/tokens";
import { calendarStatus } from "@/server/google/sync";
import { ConnectionsView } from "./connections-view";

export const generateMetadata = pageTitle("Connected apps");
export const dynamic = "force-dynamic";

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ connected?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [tokens, cal, apps] = await Promise.all([listTokens(user.id), calendarStatus(user.id), connectedApps(user.id)]);
  return (
    <ConnectionsView
      base={env().PUBLIC_URL}
      googleEnabled={features.google()}
      calendar={cal}
      tokens={tokens}
      apps={apps}
      justConnected={sp.connected === "1"}
      isDemo={user.isDemo}
    />
  );
}

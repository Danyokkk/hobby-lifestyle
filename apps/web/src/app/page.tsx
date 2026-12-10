import { currentUser } from "@/lib/session";
import { Landing } from "@/components/landing/landing";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser().catch(() => null);
  return <Landing signedIn={Boolean(user)} />;
}

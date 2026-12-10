import { requireUser } from "@/lib/session";
import { isAdmin } from "@/server/admin";
import { adminOverview, aiAdminSettings, knowledgeList, liveConversations, recentUsers, reviews } from "@/server/admin-data";
import { AdminUnlock, AdminView } from "./admin-view";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireUser();
  if (!(await isAdmin(user))) return <AdminUnlock />;
  const [overview, live, knowledge, runs, users, settings] = await Promise.all([
    adminOverview(),
    liveConversations(25),
    knowledgeList(),
    reviews(),
    recentUsers(),
    aiAdminSettings(),
  ]);
  return <AdminView overview={overview} live={live} knowledge={knowledge} runs={runs} users={users} settings={settings} />;
}

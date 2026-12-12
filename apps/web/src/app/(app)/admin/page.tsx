import { requireUser } from "@/lib/session";
import { isAdmin } from "@/server/admin";
import { adminOverview, aiAdminSettings, goalMetrics, knowledgeList, liveConversations, recentUsers, reviewerHeartbeat, reviews } from "@/server/admin-data";
import { AdminUnlock, AdminView } from "./admin-view";
import { activityFeed, appStatistics, insights } from "@/server/admin-stats";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireUser();
  if (!(await isAdmin(user))) return <AdminUnlock />;
  const [overview, live, knowledge, runs, users, settings, heartbeat, metrics, stats, feed] = await Promise.all([
    adminOverview(),
    liveConversations(25),
    knowledgeList(),
    reviews(),
    recentUsers(),
    aiAdminSettings(),
    reviewerHeartbeat(),
    goalMetrics(),
    appStatistics(),
    activityFeed(),
  ]);
  const found = await insights(stats);
  return <AdminView overview={overview} live={live} knowledge={knowledge} runs={runs} users={users} settings={settings} heartbeat={heartbeat} metrics={metrics} stats={stats} feed={feed} insights={found} />;
}

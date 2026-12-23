import { requireUser } from "@/lib/session";
import { pageTitle } from "@/lib/page-title";
import { storedNotices } from "@/server/notify";
import { NotificationsView } from "./notifications-view";

export const generateMetadata = pageTitle("Notifications");

export default async function NotificationsPage() {
  const user = await requireUser();
  return <NotificationsView initial={await storedNotices(user.id, 40)} />;
}

import { requireUser } from "@/lib/session";
import { storedNotices } from "@/server/notify";
import { NotificationsView } from "./notifications-view";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  return <NotificationsView initial={await storedNotices(user.id, 40)} />;
}

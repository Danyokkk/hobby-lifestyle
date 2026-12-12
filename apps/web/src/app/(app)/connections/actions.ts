"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { logAction } from "@/server/activity";
import { createToken, disconnectApp, revokeToken } from "@/server/tokens";
import { calendarStatus, disconnectCalendar, syncUser } from "@/server/google/sync";

export async function createTokenAction(name: string) {
  const u = await requireUser();
  void logAction(u.id, "create_token");
  const t = await createToken(u.id, name);
  revalidatePath("/connections");
  return t;
}

export async function revokeTokenAction(id: string) {
  const u = await requireUser();
  void logAction(u.id, "revoke_token");
  await revokeToken(u.id, id);
  revalidatePath("/connections");
}

export async function disconnectAppAction(clientId: string) {
  const u = await requireUser();
  void logAction(u.id, "disconnect_app");
  await disconnectApp(u.id, clientId);
  revalidatePath("/connections");
}

export async function syncNowAction() {
  const u = await requireUser();
  void logAction(u.id, "sync_now");
  const r = await syncUser(u.id);
  revalidatePath("/", "layout");
  return { result: r, status: await calendarStatus(u.id) };
}

export async function disconnectCalendarAction(removeCalendar: boolean) {
  const u = await requireUser();
  void logAction(u.id, "disconnect_calendar");
  await disconnectCalendar(u.id, removeCalendar);
  revalidatePath("/connections");
}

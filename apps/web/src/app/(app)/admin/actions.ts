"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { allow, clientIp } from "@/server/rate-limit";
import { eq } from "drizzle-orm";
import { assistantKnowledge, db, newId } from "@hobby/db";
import { currentUser } from "@/lib/session";
import { isAdmin, unlockAdmin } from "@/server/admin";
import { liveConversations } from "@/server/admin-data";
import { runReview } from "@/server/assistant/reviewer";
import { setSetting } from "@/server/settings";

async function guard() {
  if (!(await isAdmin(await currentUser()))) throw new Error("Admins only.");
}

export async function unlockAdminAction(password: string) {
  // Only signed-in people may try, and only a few times: the password must not be guessable by brute force.
  const u = await currentUser();
  if (!u) return false;
  const ip = clientIp(await headers());
  if (!allow(`admin:${u.id}`, 5, 15 * 60_000) || !allow(`admin-ip:${ip}`, 10, 15 * 60_000)) return false;
  const ok = await unlockAdmin(String(password ?? "").slice(0, 200));
  if (ok) revalidatePath("/admin");
  return ok;
}

export async function liveAction() {
  await guard();
  return liveConversations(25);
}

export async function runReviewAction() {
  await guard();
  const r = await runReview({ force: true });
  revalidatePath("/admin");
  return r;
}

export async function knowledgeStatusAction(id: string, status: "active" | "pending" | "disabled") {
  await guard();
  await db().update(assistantKnowledge).set({ status }).where(eq(assistantKnowledge.id, id));
  revalidatePath("/admin");
}

export async function knowledgeSaveAction(input: { id?: string; kind: string; title: string; content: string }) {
  await guard();
  if (input.id) {
    await db().update(assistantKnowledge).set({ kind: input.kind, title: input.title, content: input.content, createdBy: "admin" }).where(eq(assistantKnowledge.id, input.id));
  } else {
    await db().insert(assistantKnowledge).values({ id: newId("kn"), kind: input.kind, title: input.title, content: input.content, status: "active", confidence: 1, createdBy: "admin" });
  }
  revalidatePath("/admin");
}

export async function knowledgeDeleteAction(id: string) {
  await guard();
  await db().delete(assistantKnowledge).where(eq(assistantKnowledge.id, id));
  revalidatePath("/admin");
}

export async function saveAiSettingsAction(s: { model: string; assistantEffort: string; plannerEffort: string; baseUrl: string; autoApprove: number; minBatch: number; instructions: string }) {
  await guard();
  await Promise.all([
    setSetting("ai.model", s.model.trim()),
    setSetting("ai.assistantEffort", s.assistantEffort),
    setSetting("ai.plannerEffort", s.plannerEffort),
    setSetting("ai.baseUrl", s.baseUrl.trim()),
    setSetting("learning.autoApprove", Math.min(1, Math.max(0, s.autoApprove))),
    setSetting("learning.minBatch", Math.max(1, Math.round(s.minBatch))),
    setSetting("assistant.instructions", s.instructions.slice(0, 4000)),
  ]);
  revalidatePath("/admin");
}

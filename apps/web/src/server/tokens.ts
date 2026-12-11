import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { apiToken, db, newId, oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken, user } from "@hobby/db";

/**
 * Personal access tokens for the MCP server and the CLI. The token is shown once; only its
 * SHA-256 is stored. Format: hl_<40 url-safe characters>.
 */
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createToken(userId: string, name: string) {
  const token = `hl_${randomBytes(30).toString("base64url")}`;
  const row = { id: newId("tok"), userId, name: name.slice(0, 60) || "My token", tokenHash: hash(token), prefix: token.slice(0, 9) };
  await db().insert(apiToken).values(row);
  return { token, id: row.id, name: row.name, prefix: row.prefix };
}

export async function listTokens(userId: string) {
  return db()
    .select({ id: apiToken.id, name: apiToken.name, prefix: apiToken.prefix, createdAt: apiToken.createdAt, lastUsedAt: apiToken.lastUsedAt })
    .from(apiToken)
    .where(eq(apiToken.userId, userId))
    .orderBy(desc(apiToken.createdAt));
}

export async function revokeToken(userId: string, id: string) {
  await db().delete(apiToken).where(and(eq(apiToken.id, id), eq(apiToken.userId, userId)));
}

/** The user a token belongs to, or null. Marks the token as used (at most once a minute). */
export async function userForToken(token: string | null | undefined) {
  if (!token || !token.startsWith("hl_") || token.length < 20) return null;
  const [row] = await db()
    .select({ id: apiToken.id, userId: apiToken.userId, lastUsedAt: apiToken.lastUsedAt, name: user.name })
    .from(apiToken)
    .innerJoin(user, eq(user.id, apiToken.userId))
    .where(eq(apiToken.tokenHash, hash(token)));
  if (!row) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000)
    await db().update(apiToken).set({ lastUsedAt: new Date() }).where(eq(apiToken.id, row.id));
  return { userId: row.userId, name: row.name };
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : null;
}

/** AI apps the person allowed through "Sign in to Hobby Lifestyle" (OAuth), newest first. */
export async function connectedApps(userId: string) {
  const rows = await db()
    .select({ clientId: oauthConsent.clientId, name: oauthClient.name, uri: oauthClient.uri, createdAt: oauthConsent.createdAt })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(eq(oauthConsent.userId, userId))
    .orderBy(desc(oauthConsent.createdAt));
  return rows.map((r) => ({ ...r, name: r.name || "AI app" }));
}

/** Disconnects an AI app: its permission and every token it holds stop working at once. */
export async function disconnectApp(userId: string, clientId: string) {
  const mine = and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId));
  await db().delete(oauthAccessToken).where(mine);
  await db().delete(oauthRefreshToken).where(and(eq(oauthRefreshToken.userId, userId), eq(oauthRefreshToken.clientId, clientId)));
  await db().delete(oauthConsent).where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)));
}

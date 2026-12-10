import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { apiToken, db, newId, user } from "@hobby/db";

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

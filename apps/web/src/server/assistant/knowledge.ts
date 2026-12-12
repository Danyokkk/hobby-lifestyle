import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { assistantKnowledge, db } from "@hobby/db";

/** Words worth searching for (letters and digits, 3+ characters, any language). */
function terms(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize("NFKC")
    .match(/[\p{L}\p{N}]{3,}/gu);
  return [...new Set(words ?? [])].slice(0, 10);
}

/** The knowledge entries that match a question best (full-text search, any word matches). */
export async function relevantKnowledge(question: string, limit = 5) {
  const t = terms(question);
  if (!t.length) return [];
  const query = t.map((w) => w.replace(/'/g, "")).join(" | ");
  const doc = sql`to_tsvector('simple', ${assistantKnowledge.title} || ' ' || ${assistantKnowledge.content})`;
  const rows = await db()
    .select()
    .from(assistantKnowledge)
    .where(and(eq(assistantKnowledge.status, "active"), ne(assistantKnowledge.kind, "insight"), sql`${doc} @@ to_tsquery('simple', ${query})`))
    .orderBy(desc(sql`ts_rank(${doc}, to_tsquery('simple', ${query})) * ${assistantKnowledge.confidence}`))
    .limit(limit);
  if (rows.length)
    await db()
      .update(assistantKnowledge)
      .set({ uses: sql`${assistantKnowledge.uses} + 1` })
      .where(inArray(assistantKnowledge.id, rows.map((r) => r.id)));
  return rows;
}

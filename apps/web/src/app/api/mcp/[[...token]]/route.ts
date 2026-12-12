import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { requireMcpAuth } from "@better-auth/mcp";
import { and, eq } from "drizzle-orm";
import { db, oauthConsent } from "@hobby/db";
import { auth, mcpResource } from "@/lib/auth";
import { bearer, userForToken } from "@/server/tokens";
import { runTool } from "@/server/assistant/tools";
import { aiDraft, builtinDraft, weeksBetween, type GoalInput } from "@/server/planner";
import { saveDraftAsGoal } from "@/server/data";
import { checkGoal } from "@/server/planner/check";
import { reasonText } from "@/lib/goal-check";
import { isoDate } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Hobby Lifestyle as an MCP server, so ChatGPT, Claude, Gemini, Cursor, OpenClaw (any MCP client)
 * can read and change your hobby plan. Authenticate with a personal token from /connections:
 *   - as a header:  Authorization: Bearer hl_…      url: https://hobby.daan1k.xyz/api/mcp
 *   - or in the URL (for apps that only take a URL): https://hobby.daan1k.xyz/api/mcp/hl_…
 */
// Tool answers that start with "Error" are flagged, so the AI app knows the action did not happen.
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }], ...(t.startsWith("Error") ? { isError: true } : {}) });

function handlerFor(userId: string) {
  const tool = async (name: string, args: Record<string, unknown>) => text((await runTool(userId, name, args)).result);
  return createMcpHandler(
    (server) => {
      server.registerTool(
        "get_overview",
        { title: "Overview", description: "Your goals with ids and progress, level, streak, habits and the sessions of the next 7 days.", inputSchema: z.object({}) },
        async () => tool("get_overview", {}),
      );
      server.registerTool(
        "list_sessions",
        { title: "List sessions", description: "Practice sessions between two dates (YYYY-MM-DD, inclusive), with ids, times, status and lesson steps.", inputSchema: z.object({ from: z.string(), to: z.string() }) },
        async (a) => tool("list_sessions", a),
      );
      server.registerTool(
        "move_session",
        { title: "Move a session", description: "Move a session to a new date (YYYY-MM-DD) and start time (HH:MM). Google Calendar follows.", inputSchema: z.object({ session_id: z.string(), date: z.string(), start: z.string() }) },
        async (a) => tool("move_session", a),
      );
      server.registerTool(
        "complete_session",
        { title: "Complete a session", description: "Mark a practice session as done (earns XP).", inputSchema: z.object({ session_id: z.string() }) },
        async (a) => tool("complete_session", a),
      );
      server.registerTool(
        "skip_session",
        { title: "Skip a session", description: "Mark a session as skipped.", inputSchema: z.object({ session_id: z.string() }) },
        async (a) => tool("skip_session", a),
      );
      server.registerTool(
        "add_session",
        { title: "Add a session", description: "Add a practice session to a goal.", inputSchema: z.object({ goal_id: z.string(), date: z.string(), start: z.string(), minutes: z.number().int().min(5).max(240), title: z.string() }) },
        async (a) => tool("add_session", a),
      );
      server.registerTool(
        "create_habit",
        { title: "Create a habit", description: "Create a small recurring habit.", inputSchema: z.object({ title: z.string(), emoji: z.string().optional(), per_week: z.number().int().min(1).max(7).optional() }) },
        async (a) => tool("create_habit", a),
      );
      server.registerTool(
        "create_goal",
        {
          title: "Create a goal with a plan",
          description: "Create a new hobby goal. Hobby Lifestyle writes week-by-week milestones and a lesson for every session and schedules them. use_ai=true lets the AI coach write the curriculum (about 20-40 s).",
          inputSchema: z.object({
            hobby: z.string(),
            target: z.string(),
            level: z.string().default("Beginner"),
            deadline: z.string().describe("YYYY-MM-DD"),
            minutes: z.number().int().min(10).max(180).default(30),
            per_week: z.number().int().min(1).max(7).default(3),
            use_ai: z.boolean().default(true),
          }),
        },
        async (a) => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(a.deadline) || a.deadline <= isoDate()) return text("Error: deadline must be a date after today, as YYYY-MM-DD.");
          if (!a.hobby.trim() || a.hobby.length > 40 || a.target.trim().length < 3 || a.target.length > 200)
            return text("Error: give a hobby (up to 40 characters) and a goal (3 to 200 characters).");
          const check = await checkGoal(a.hobby, a.target);
          if (check.verdict === "invalid")
            return text(`Error: ${check.message || reasonText(check.reason)}${check.suggestions.length ? ` Try: ${check.suggestions.join(" / ")}` : ""}`);
          const input: GoalInput = { hobby: a.hobby.trim(), target: a.target.trim(), level: a.level, deadline: a.deadline, minutes: a.minutes, perWeek: a.per_week, freeSlots: [], startDate: isoDate() };
          const weeks = weeksBetween(isoDate(), a.deadline);
          let draft = builtinDraft(input, weeks);
          if (a.use_ai) {
            const gen = aiDraft(input, weeks);
            for (;;) {
              const n = await gen.next();
              if (n.done) {
                draft = n.value;
                break;
              }
            }
          }
          const saved = await saveDraftAsGoal(userId, input, draft, a.use_ai ? "ai" : "builtin");
          return text(`Created the goal (id ${saved.goalId}): ${saved.sessions} sessions over ${saved.weeks} weeks.\n${draft.summary}\nWeeks: ${draft.weeks.map((w) => `W${w.week} ${w.milestone.title}`).join("; ")}`);
        },
      );
    },
    { serverInfo: { name: "hobby-lifestyle", version: "2.0.0" } },
  );
}

async function handle(req: Request, ctx: { params: Promise<{ token?: string[] }> }) {
  const { token } = await ctx.params;
  const given = bearer(req) ?? token?.[0];
  // A personal token (hl_…) in the header or the URL.
  if (given?.startsWith("hl_") || token?.length) {
    const u = await userForToken(given);
    if (!u)
      return Response.json(
        { error: "That token is not valid. Create one at /connections, or connect with 'Sign in to Hobby Lifestyle'." },
        { status: 401, headers: { "www-authenticate": 'Bearer realm="hobby-lifestyle"' } },
      );
    return handlerFor(u.userId)(req);
  }
  // Otherwise OAuth: AI apps (ChatGPT, Claude…) sign the person in and send an access token. Without
  // one, the 401 tells them where to start (RFC 9728 protected resource metadata).
  return requireMcpAuth(
    auth(),
    async (r, claims) => {
      // Access tokens are signed and short-lived; a Disconnect in /connections still takes effect at once.
      if (!(await stillAllowed(String(claims.sub), String(claims.azp ?? ""))))
        return Response.json(
          { error: "This app was disconnected. Connect it again to continue." },
          { status: 401, headers: { "www-authenticate": `Bearer error="invalid_token", resource_metadata="${new URL(mcpResource()).origin}/.well-known/oauth-protected-resource${new URL(mcpResource()).pathname}"` } },
        );
      return handlerFor(String(claims.sub))(r);
    },
    { resource: mcpResource() },
  )(req);
}

async function stillAllowed(userId: string, clientId: string): Promise<boolean> {
  if (!userId || !clientId) return false;
  const [row] = await db()
    .select({ id: oauthConsent.id })
    .from(oauthConsent)
    .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)))
    .limit(1);
  return Boolean(row);
}

export { handle as GET, handle as POST, handle as DELETE };

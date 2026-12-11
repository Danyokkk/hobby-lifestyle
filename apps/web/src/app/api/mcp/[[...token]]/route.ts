import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { bearer, userForToken } from "@/server/tokens";
import { runTool } from "@/server/assistant/tools";
import { aiDraft, builtinDraft, weeksBetween, type GoalInput } from "@/server/planner";
import { saveDraftAsGoal } from "@/server/data";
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
          const input: GoalInput = { hobby: a.hobby, target: a.target, level: a.level, deadline: a.deadline, minutes: a.minutes, perWeek: a.per_week, freeSlots: [], startDate: isoDate() };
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
  const u = await userForToken(bearer(req) ?? token?.[0]);
  if (!u)
    return Response.json(
      { error: "Add a personal token: create one at https://hobby.daan1k.xyz/connections and send it as 'Authorization: Bearer hl_…' or put it in the URL." },
      { status: 401, headers: { "www-authenticate": 'Bearer realm="hobby-lifestyle"' } },
    );
  return handlerFor(u.userId)(req);
}

export { handle as GET, handle as POST, handle as DELETE };

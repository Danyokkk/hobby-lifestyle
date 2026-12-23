import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { requireMcpAuth } from "@better-auth/mcp";
import { and, eq } from "drizzle-orm";
import { db, oauthConsent } from "@hobby/db";
import { auth, mcpResource } from "@/lib/auth";
import { currentProfile } from "@/lib/session";
import { bearer, userForToken } from "@/server/tokens";
import { runTool } from "@/server/assistant/tools";
import { aiDraft, builtinDraft, weeksBetween, type GoalInput } from "@/server/planner";
import { saveDraftAsGoal } from "@/server/data";
import { checkGoal } from "@/server/planner/check";
import { reasonText } from "@/lib/goal-check";
import { addDays, isoDate } from "@/lib/utils";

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

// Read tools change nothing; the rest only touch this person's own hobby plan (nothing outside, nothing lost).
const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

/** Told to the AI app when it connects: this is the person's hobby calendar, so it never sends them elsewhere. */
const INSTRUCTIONS = `Hobby Lifestyle is the person's hobby planner and calendar: goals, practice sessions with lessons, habits and progress. When they ask to add, plan, remind, move or check anything about a hobby (practice, a class, a training, a lesson, a reminder on a date), do it here with these tools. Do not suggest another calendar app: sessions added here also appear in their Google Calendar when they connected it in Hobby Lifestyle.
- One session or reminder ("fencing on 21 December", "добавь фехтование на 21 декабря"): add_session with the hobby name and the date; start is optional (their free time is used) and a hobby without a goal gets one automatically.
- A hobby they want to learn over weeks: create_goal (a full plan with a lesson for every session). Ask for what is missing first.
- Ids come from get_overview or list_sessions. Dates are YYYY-MM-DD, times HH:MM (24-hour), in the person's time zone.
- Reply in the person's language (English or Russian).`;

function serverInfo() {
  const origin = new URL(mcpResource()).origin;
  // Name, logo and website the AI app shows for this connector (MCP serverInfo icons).
  return {
    name: "hobby-lifestyle",
    title: "Hobby Lifestyle",
    version: "2.1.0",
    websiteUrl: origin,
    icons: [
      { src: `${origin}/icon-512.png`, mimeType: "image/png", sizes: ["512x512"] },
      { src: `${origin}/icon-192.png`, mimeType: "image/png", sizes: ["192x192"] },
      { src: `${origin}/icon.svg`, mimeType: "image/svg+xml", sizes: ["any"] },
    ],
  };
}

function handlerFor(userId: string) {
  const tool = async (name: string, args: Record<string, unknown>) => text((await runTool(userId, name, args)).result);
  return createMcpHandler(
    (server) => {
      server.registerTool(
        "get_overview",
        { title: "Overview", description: "Their goals with ids and progress, level, streak, habits and the sessions of the next 7 days.", inputSchema: z.object({}), annotations: READ },
        async () => tool("get_overview", {}),
      );
      server.registerTool(
        "list_sessions",
        { title: "List sessions", description: "Practice sessions in their Hobby Lifestyle calendar between two dates (YYYY-MM-DD, inclusive), with ids, times, status and lesson steps.", inputSchema: z.object({ from: z.string(), to: z.string() }), annotations: READ },
        async (a) => tool("list_sessions", a),
      );
      server.registerTool(
        "move_session",
        { title: "Move a session", description: "Move a session to a new date (YYYY-MM-DD) and start time (HH:MM). Google Calendar follows.", inputSchema: z.object({ session_id: z.string(), date: z.string(), start: z.string() }), annotations: WRITE },
        async (a) => tool("move_session", a),
      );
      server.registerTool(
        "complete_session",
        { title: "Complete a session", description: "Mark a practice session as done (earns XP).", inputSchema: z.object({ session_id: z.string() }), annotations: WRITE },
        async (a) => tool("complete_session", a),
      );
      server.registerTool(
        "skip_session",
        { title: "Skip a session", description: "Mark a session as skipped.", inputSchema: z.object({ session_id: z.string() }), annotations: WRITE },
        async (a) => tool("skip_session", a),
      );
      server.registerTool(
        "add_session",
        {
          title: "Add a session or reminder",
          description:
            "Put a hobby session or reminder into their Hobby Lifestyle calendar (it also appears in their Google Calendar when connected). Give the hobby name in any language (e.g. Fencing, фехтование) or a goal_id; a hobby without a goal gets one automatically. Leave start out to use their free time that day.",
          inputSchema: z.object({
            hobby: z.string().optional().describe("The hobby, e.g. Fencing or Фехтование. Use this or goal_id."),
            goal_id: z.string().optional().describe("From get_overview, if you already have it."),
            date: z.string().optional().describe("YYYY-MM-DD. Default: today."),
            start: z.string().optional().describe("HH:MM, 24-hour. Default: their free time that day."),
            minutes: z.number().int().min(5).max(240).optional().describe("Default 60."),
            title: z.string().optional().describe("Default: the hobby name."),
          }),
          annotations: WRITE,
        },
        async (a) => tool("add_session", a),
      );
      server.registerTool(
        "create_habit",
        { title: "Create a habit", description: "Create a small recurring habit.", inputSchema: z.object({ title: z.string(), emoji: z.string().optional(), per_week: z.number().int().min(1).max(7).optional() }), annotations: WRITE },
        async (a) => tool("create_habit", a),
      );
      server.registerTool(
        "create_goal",
        {
          title: "Create a goal with a plan",
          description:
            "Create a hobby goal to learn over weeks: Hobby Lifestyle writes week-by-week milestones and a lesson for every session and schedules them in their free time. use_ai=true lets the AI coach write the curriculum (about 20-40 s). For a single session or reminder use add_session instead.",
          annotations: WRITE,
          inputSchema: z.object({
            hobby: z.string(),
            target: z.string(),
            level: z.string().default("Beginner"),
            deadline: z.string().optional().describe("YYYY-MM-DD. Default: 8 weeks from today."),
            minutes: z.number().int().min(10).max(180).default(30),
            per_week: z.number().int().min(1).max(7).default(3),
            use_ai: z.boolean().default(true),
          }),
        },
        async (a) => {
          const deadline = a.deadline ?? addDays(isoDate(), 56);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline <= isoDate()) return text("Error: deadline must be a date after today, as YYYY-MM-DD.");
          if (!a.hobby.trim() || a.hobby.length > 40 || a.target.trim().length < 3 || a.target.length > 200)
            return text("Error: give a hobby (up to 40 characters) and a goal (3 to 200 characters).");
          const check = await checkGoal(a.hobby, a.target);
          if (check.verdict === "invalid")
            return text(`Error: ${check.message || reasonText(check.reason)}${check.suggestions.length ? ` Try: ${check.suggestions.join(" / ")}` : ""}`);
          const input: GoalInput = { hobby: a.hobby.trim(), target: a.target.trim(), level: a.level, deadline, minutes: a.minutes, perWeek: a.per_week, freeSlots: [], startDate: isoDate() };
          const weeks = weeksBetween(isoDate(), deadline);
          const lang = await currentProfile(userId).then((p) => (p.lang === "ru" ? "ru" : "en")).catch(() => "en" as const);
          let draft = builtinDraft(input, weeks, lang);
          if (a.use_ai) {
            const gen = aiDraft(input, weeks, undefined, lang);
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
    { serverInfo: serverInfo(), instructions: INSTRUCTIONS },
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

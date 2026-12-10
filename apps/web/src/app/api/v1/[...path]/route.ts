import { bearer, userForToken } from "@/server/tokens";
import { runTool } from "@/server/assistant/tools";
import { chat } from "@/server/assistant/chat";
import { currentProfile } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * The public API behind the `hobby` CLI and automations (Bearer token from /connections).
 *   GET  /api/v1/overview
 *   GET  /api/v1/sessions?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   POST /api/v1/tool    {"name": "...", "args": {...}}   any assistant tool (move_session, complete_session, …)
 *   POST /api/v1/ask     {"message": "..."}               ask the assistant (plain text answer)
 */
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const u = await userForToken(bearer(req));
  if (!u) return Response.json({ error: "Missing or wrong token. Create one at /connections." }, { status: 401 });
  const { path } = await ctx.params;
  const route = path.join("/");
  const url = new URL(req.url);
  const json = (r: { result: string }) => {
    try {
      return Response.json(JSON.parse(r.result));
    } catch {
      return Response.json({ result: r.result });
    }
  };
  if (req.method === "GET" && route === "overview") return json(await runTool(u.userId, "get_overview", {}));
  if (req.method === "GET" && route === "sessions")
    return json(await runTool(u.userId, "list_sessions", { from: url.searchParams.get("from") ?? "", to: url.searchParams.get("to") ?? "" }));
  if (req.method === "POST" && route === "tool") {
    const body = (await req.json().catch(() => ({}))) as { name?: string; args?: Record<string, unknown> };
    if (!body.name || ["open_page", "start_tutorial"].includes(body.name)) return Response.json({ error: "Unknown tool." }, { status: 400 });
    return json(await runTool(u.userId, body.name, body.args ?? {}));
  }
  if (req.method === "POST" && route === "ask") {
    const body = (await req.json().catch(() => ({}))) as { message?: string; threadId?: string };
    if (!body.message?.trim()) return Response.json({ error: "Empty message." }, { status: 400 });
    const profile = await currentProfile(u.userId);
    let answer = "";
    let threadId = "";
    const tools: string[] = [];
    for await (const ev of chat({ userId: u.userId, firstName: u.name.split(" ")[0] ?? u.name, learnable: profile.assistantLearning, threadId: body.threadId, message: body.message, page: "cli", voice: false })) {
      if (ev.type === "delta") answer += ev.text;
      if (ev.type === "thread") threadId = ev.id;
      if (ev.type === "tool") tools.push(ev.label);
      if (ev.type === "error") return Response.json({ error: ev.message }, { status: 502 });
    }
    return Response.json({ answer, tools, threadId });
  }
  return Response.json({ error: "Not found." }, { status: 404 });
}

export { handle as GET, handle as POST };

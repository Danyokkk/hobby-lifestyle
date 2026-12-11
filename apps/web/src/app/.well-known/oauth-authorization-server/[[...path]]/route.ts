import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** OAuth discovery for AI apps that connect to the MCP server (answered by Better Auth's mcp plugin). */
const handler = (req: Request) => auth().handler(req);
export { handler as GET, handler as HEAD };

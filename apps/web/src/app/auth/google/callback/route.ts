import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * The redirect URI registered in the Google client (kept from version 1). A Next.js rewrite keeps the
 * original address on the request, which Better Auth's router does not know, so hand the request over
 * under Better Auth's own callback path instead. Covers Google sign-in and "Connect Google Calendar".
 */
function forward(req: Request) {
  const url = new URL(req.url);
  url.pathname = "/api/auth/callback/google";
  return auth().handler(new Request(url, req));
}

export const GET = forward;
export const POST = forward;

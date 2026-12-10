export const dynamic = "force-dynamic";

/** Health check for the VPS (Docker HEALTHCHECK, deploy.sh, GitHub Deploy workflow). */
export function GET() {
  return new Response("pong", { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
}

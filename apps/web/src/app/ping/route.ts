export const dynamic = "force-dynamic";

/** Health check for the VPS (Docker HEALTHCHECK, deploy.sh) and the GitHub workflows; x-build tells versions apart. */
export function GET() {
  return new Response("pong", { headers: { "content-type": "text/plain", "cache-control": "no-store", "x-build": process.env.BUILD_STAMP ?? "" } });
}

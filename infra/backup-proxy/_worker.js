/**
 * Backup address for Hobby Lifestyle: https://hobby-lifestyle.pages.dev
 *
 * Some networks (school and venue Wi-Fi with category filters) block *.daan1k.xyz. This tiny
 * Cloudflare Pages worker forwards every request to the real app, so the same app, accounts and
 * data are reachable under pages.dev. It keeps nothing.
 *
 * Origin and Referer are rewritten to the real address, so sign-in (Better Auth) and Next.js
 * server actions accept the requests; redirects and cookies come back for the pages.dev address.
 * Google sign-in still returns to hobby.daan1k.xyz (its registered redirect), so on a filtered
 * network use email, a passkey or the demo.
 *
 * Deploy: Cloudflare Pages project "hobby-lifestyle", direct upload of this file (no build step).
 */
const ORIGIN = "https://hobby.daan1k.xyz";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const self = url.origin;
    const headers = new Headers(request.headers);
    headers.delete("host");
    if (headers.has("origin")) headers.set("origin", ORIGIN);
    const referer = headers.get("referer");
    if (referer && referer.startsWith(self)) headers.set("referer", ORIGIN + referer.slice(self.length));
    headers.set("x-hobby-via", "pages.dev");

    const upstream = await fetch(ORIGIN + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    const out = new Headers(upstream.headers);
    const location = out.get("location");
    if (location && location.startsWith(ORIGIN)) out.set("location", self + location.slice(ORIGIN.length));
    // Cookies belong to whichever address the browser is on.
    const cookies = upstream.headers.getSetCookie ? upstream.headers.getSetCookie() : [];
    if (cookies.length) {
      out.delete("set-cookie");
      for (const c of cookies) out.append("set-cookie", c.replace(/;\s*domain=[^;]*/i, ""));
    }
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
  },
};

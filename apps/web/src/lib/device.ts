/** Small, pure helpers for the activity log (unit-tested). */

/** Demo accounts get an address on a domain that does not exist; the server marks them as demos by it. */
export const DEMO_DOMAIN = "@demo.hobby.local";

/** "Chrome on Windows", "Safari on iPhone": enough to recognise a device, nothing more. */
export function deviceOf(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  if (!ua) return "Unknown device";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /CrOS/.test(ua)
              ? "ChromeOS"
              : /Linux/.test(ua)
                ? "Linux"
                : "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS/.test(ua)
          ? "Firefox"
          : /CriOS|Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : /bot|crawl|spider|curl|node|python|Playwright/i.test(ua)
                ? "Script"
                : "Browser";
  return os ? `${browser} on ${os}` : browser;
}

/** The address with its last part hidden: 203.0.113.x, or 2001:db8:85a3::x. "local" for this computer. */
export function shortIp(ip: string | null | undefined): string | null {
  const v = (ip ?? "").trim();
  if (!v) return null;
  if (v === "local" || v === "::1" || v === "127.0.0.1" || v.startsWith("::ffff:127.")) return "local";
  const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(v);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.x`;
  if (v.includes(":")) {
    const groups = v.split(":").map((g) => g.replace(/^0+(?=.)/, ""));
    // The loopback written out in full (0000:...:0001) is this computer too.
    if (groups.every((g, i) => g === "" || g === "0" || (i === groups.length - 1 && g === "1"))) return "local";
    const head = groups.filter(Boolean).slice(0, 3);
    return head.length ? `${head.join(":")}::x` : null;
  }
  return null;
}

/** How a sign-in happened, from the auth endpoint that opened the session. */
export function methodOf(path: string | null | undefined, provider: string | null | undefined, email: string | null | undefined): string {
  if (email?.endsWith(DEMO_DOMAIN)) return "demo";
  const p = path ?? "";
  if (p.startsWith("/callback") || p.startsWith("/oauth2/callback") || p.startsWith("/one-tap")) return (provider ?? "google").toLowerCase();
  if (p.startsWith("/passkey")) return "passkey";
  if (p.startsWith("/sign-in/email") || p.startsWith("/sign-up/email")) return "email";
  return p ? "other" : "server";
}

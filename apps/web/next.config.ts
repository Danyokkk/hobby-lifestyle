import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// Local development reads the secrets from the repository's .env (the same file the old app used);
// LOCAL_DATABASE_URL in apps/web/.env.local points development at the local Postgres instead of Supabase.
if (process.env.NODE_ENV !== "production") {
  try {
    process.loadEnvFile("../../.env");
  } catch {
    /* no root .env: fine */
  }
  try {
    process.loadEnvFile(".env.local");
  } catch {
    /* no .env.local */
  }
  if (process.env.LOCAL_DATABASE_URL) process.env.DATABASE_URL = process.env.LOCAL_DATABASE_URL;
  if (process.env.LOCAL_PUBLIC_URL) process.env.PUBLIC_URL = process.env.LOCAL_PUBLIC_URL;
}

// Which build is running: /ping sends it back, so the Deploy workflow can tell the new version from the old one.
// Kept in the environment so every build worker uses the same value.
process.env.BUILD_STAMP ??= new Date().toISOString();

const nextConfig: NextConfig = {
  env: { BUILD_STAMP: process.env.BUILD_STAMP },
  output: "standalone",
  // fileURLToPath, not URL.pathname: the latter gives "/C:/…%20…" on Windows and breaks the dev server there.
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  transpilePackages: ["@hobby/config", "@hobby/db"],
  serverExternalPackages: ["postgres", "web-push"],
  poweredByHeader: false,
  experimental: {
    // Tabs you just visited come back from the browser's router cache for 30 s, and the main tabs prefetched
    // in full stay fresh for 2 minutes. Any change calls router.refresh(), which clears this cache.
    staleTimes: { dynamic: 30, static: 120 },
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=()" },
          // Always https from the second visit on (browsers ignore this header on plain http, so local work is unaffected).
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          // No other site may put the app in a frame (clickjacking), swap its base address or load plug-ins.
          // Scripts are not restricted here: Next.js needs inline scripts, and a nonce would make every page dynamic.
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // The service worker must always be checked for updates.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;

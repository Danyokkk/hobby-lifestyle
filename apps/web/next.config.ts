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

const nextConfig: NextConfig = {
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
          { key: "Permissions-Policy", value: "microphone=(self), camera=()" },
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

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
  outputFileTracingRoot: new URL("../../", import.meta.url).pathname,
  transpilePackages: ["@hobby/config", "@hobby/db"],
  serverExternalPackages: ["postgres", "web-push"],
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return [
      // The redirect URI already registered in the Google client (kept from version 1).
      { source: "/auth/google/callback", destination: "/api/auth/callback/google" },
    ];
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

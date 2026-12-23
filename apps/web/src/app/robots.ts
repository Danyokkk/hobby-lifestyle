import type { MetadataRoute } from "next";
import { BRAND } from "@hobby/config";

/** Search engines see the public pages; the app itself needs an account, so there is nothing to index there. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/oauth/", "/admin", "/today", "/calendar", "/goals", "/habits", "/stats", "/community", "/connections", "/settings", "/notifications", "/new", "/lesson/", "/offline"],
    },
    sitemap: `${BRAND.url}/sitemap.xml`,
  };
}

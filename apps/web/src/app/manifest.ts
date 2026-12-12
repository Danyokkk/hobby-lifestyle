import type { MetadataRoute } from "next";
import { BRAND } from "@hobby/config";

/** Install Hobby Lifestyle as an app on phones and computers. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: BRAND.name,
    short_name: "Hobby",
    description: BRAND.tagline,
    start_url: "/today?source=app",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    categories: ["education", "lifestyle", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      // Long-press the app icon: straight into practice (like a home-screen widget, without one).
      { name: "Start my next session", short_name: "Practise", url: "/lesson/next", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "10 minutes now", short_name: "10 minutes", url: "/lesson/next?quick=10", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Today", url: "/today", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Planner", url: "/calendar", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}

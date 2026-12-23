import type { MetadataRoute } from "next";
import { BRAND } from "@hobby/config";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: BRAND.url, changeFrequency: "weekly", priority: 1, alternates: { languages: { en: BRAND.url, ru: `${BRAND.url}/?lang=ru` } } },
    { url: `${BRAND.url}/start`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BRAND.url}/login`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BRAND.url}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${BRAND.url}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
}

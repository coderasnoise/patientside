import type { MetadataRoute } from "next";
import { PRIVATE_PATHS } from "@/lib/seo/sitemap";
import { siteOrigin } from "@/lib/seo/url";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}

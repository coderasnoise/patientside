import type { MetadataRoute } from "next";
import { listPosts } from "@/lib/blog";
import { listPublishedPages } from "@/lib/content/public";
import { getSupabasePublicEnv } from "@/lib/env";
import { buildSitemap } from "@/lib/seo/sitemap";
import { siteOrigin } from "@/lib/seo/url";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Published text pages come from the database. If it cannot be reached (for example a build without
  // Supabase settings) the sitemap still lists every other page.
  let pages: { slug: string; updatedAt: string }[] = [];
  try {
    getSupabasePublicEnv(); // throws before the cached read when the settings are missing
    pages = await listPublishedPages();
  } catch {
    pages = [];
  }
  return buildSitemap(siteOrigin(), { posts: listPosts({ includeDrafts: false }), pages });
}

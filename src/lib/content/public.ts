import { cacheLife, cacheTag } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";
import { PAGES_TAG, pageTag } from "./tags";
import { isValidSlug } from "./validation";

export type PublicPage = { slug: string; title: string; body: string };

// A published page, read with the anonymous key (RLS returns published rows only) and cached until an
// admin saves it (updateTag in the panel actions). Returns null for a missing/unpublished page.
// Errors are thrown, never cached. Callers must validate the slug first so the cache cannot be
// filled with arbitrary keys.
export async function getPublishedPage(slug: string): Promise<PublicPage | null> {
  "use cache";
  cacheTag(PAGES_TAG, pageTag(slug));
  cacheLife({ stale: 30, revalidate: 3600, expire: 86400 });

  if (!isValidSlug(slug)) return null;
  const supabase = createAnonClient();
  const { data, error } = await supabase
    .from("site_pages")
    .select("slug, title, body")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) throw new Error(`site page query failed: ${error.code ?? "unknown"}`);
  return data ? { slug: data.slug, title: data.title, body: data.body } : null;
}

// Slugs and update times of every published page, for the sitemap. Same cache tag as the pages, so a save
// in the panel refreshes it. Errors are thrown, never cached.
export async function listPublishedPages(): Promise<{ slug: string; updatedAt: string }[]> {
  "use cache";
  cacheTag(PAGES_TAG);
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });

  const supabase = createAnonClient();
  const { data, error } = await supabase
    .from("site_pages")
    .select("slug, updated_at")
    .eq("published", true)
    .order("slug");
  if (error) throw new Error(`site pages list failed: ${error.code ?? "unknown"}`);
  return (data ?? []).filter((r) => isValidSlug(r.slug)).map((r) => ({ slug: r.slug, updatedAt: r.updated_at }));
}

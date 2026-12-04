import type { MetadataRoute } from "next";
import type { BlogPost } from "@/lib/blog";

// The fixed public pages. Account, checkout, login and panel pages are private and never listed.
export const STATIC_ROUTES: readonly { path: string; changeFrequency: "weekly" | "monthly"; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/packages", changeFrequency: "weekly", priority: 0.9 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.7 },
];

// Pure builder so it can be tested without Next or a database.
export function buildSitemap(
  origin: string,
  { posts, pages }: { posts: readonly BlogPost[]; pages: readonly { slug: string; updatedAt: string }[] },
): MetadataRoute.Sitemap {
  const url = (path: string) => new URL(path, `${origin}/`).href;
  const published = posts.filter((p) => p.status === "published");
  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((r) => ({
    url: url(r.path),
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
  if (published.length > 0) {
    const newest = published.map((p) => p.updatedAt ?? p.publishedAt).sort().at(-1);
    entries.push({ url: url("/blog"), lastModified: newest, changeFrequency: "weekly", priority: 0.8 });
    for (const p of published) {
      entries.push({
        url: url(`/blog/${p.slug}`),
        lastModified: p.updatedAt ?? p.publishedAt,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }
  }
  for (const page of pages) {
    entries.push({ url: url(`/p/${page.slug}`), lastModified: page.updatedAt, changeFrequency: "monthly", priority: 0.3 });
  }
  return entries;
}

// Paths crawlers should skip. These pages are private or only make sense for a signed-in user.
export const PRIVATE_PATHS = ["/panel", "/account", "/checkout", "/api/", "/auth/"] as const;

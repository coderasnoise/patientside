import { ALL_POSTS } from "./posts";
import type { BlogPost } from "./types";

export type { BlogPost } from "./types";

// Drafts are visible only in local development. Preview and production deployments run with
// NODE_ENV=production, so a draft can never reach a public URL.
export function draftsVisible(env: string | undefined = process.env.NODE_ENV): boolean {
  return env === "development";
}

const byNewest = (a: BlogPost, b: BlogPost) =>
  b.publishedAt.localeCompare(a.publishedAt) || a.title.localeCompare(b.title);

// Posts a visitor may see, newest first.
export function listPosts(
  { includeDrafts = draftsVisible() }: { includeDrafts?: boolean } = {},
  posts: readonly BlogPost[] = ALL_POSTS,
): BlogPost[] {
  return posts.filter((p) => includeDrafts || p.status === "published").toSorted(byNewest);
}

export function getPost(
  slug: string,
  { includeDrafts = draftsVisible() }: { includeDrafts?: boolean } = {},
  posts: readonly BlogPost[] = ALL_POSTS,
): BlogPost | null {
  const post = posts.find((p) => p.slug === slug);
  if (!post) return null;
  return includeDrafts || post.status === "published" ? post : null;
}

// Every slug, drafts included. generateStaticParams must return at least one entry under Cache Components;
// drafts are pre-rendered as 404s in production.
export function allSlugs(posts: readonly BlogPost[] = ALL_POSTS): string[] {
  return posts.map((p) => p.slug);
}

// Rough reading time at 200 words a minute, at least one minute.
export function readingMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

// "4 December 2026", fixed to UTC and en-GB so server and client agree.
export function formatPostDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

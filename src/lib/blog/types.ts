export type BlogPostStatus = "draft" | "published";

export type BlogPost = {
  // URL part: lowercase letters, digits and single hyphens (same rule as site pages).
  slug: string;
  title: string;
  // One or two sentences, 50 to 160 characters: used as the meta description, the Open Graph text and
  // the summary on the blog list.
  description: string;
  // "draft" posts are never listed, never in the sitemap and answer 404 in production. They are visible
  // only in local development (`pnpm dev`) so the text can be checked before it goes live.
  status: BlogPostStatus;
  // ISO dates (YYYY-MM-DD).
  publishedAt: string;
  updatedAt?: string;
  // Body in the same small format as the panel page texts (see src/lib/content/render.ts):
  // paragraphs, "## " / "### " headings, "- " lists, **bold**, [text](https://...) links.
  body: string;
};

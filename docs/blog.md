# Blog and search visibility

## What is in place

- `/blog` lists published posts, newest first. With no published post it shows a short "No articles yet" box,
  is marked `noindex`, and the footer hides its Blog link.
- `/blog/<slug>` shows one post with `BlogPosting` and `BreadcrumbList` structured data and its own social card.
- `/sitemap.xml` lists the home, packages and FAQ pages, the blog and every published post, and the published
  text pages from the panel (`/p/...`). Drafts are never listed.
- `/robots.txt` allows the site, blocks `/panel`, `/account`, `/checkout`, `/api/` and `/auth/`, and points to
  the sitemap.
- Every public page has a title, description, canonical URL and Open Graph and Twitter tags. The default social
  card is `src/app/opengraph-image.tsx`; each post gets its own card with its title.
- The home page carries `Organization` and `WebSite` data, the FAQ page keeps its `FAQPage` data.

All absolute URLs use `NEXT_PUBLIC_SITE_URL` (then the Vercel production domain, then localhost). It is read at
build time, so set it for Production before the build that should go live.

Current value for Production: `https://patientside-opal.vercel.app` (the Vercel domain). When the real domain
is connected, change `NEXT_PUBLIC_SITE_URL` in Vercel to it and redeploy, so the sitemap, robots.txt, canonical
and social URLs move to the new domain.

## Adding a post

1. Copy `src/lib/blog/posts/sample-draft-post-layout.ts` to a new file named after the slug.
2. Fill in `slug`, `title` (10 to 90 characters), `description` (50 to 160 characters), `publishedAt`
   (`YYYY-MM-DD`) and `body`. The body uses the same small format as the panel page texts: paragraphs,
   `## ` and `### ` headings, `- ` lists, `**bold**` and `[text](https://...)` links.
3. Keep `status: "draft"` and add the post to `src/lib/blog/posts/index.ts`.
4. Run `pnpm dev` and open `/blog`: drafts are visible only in local development, with a Draft badge.
5. When the text is approved, change `status` to `"published"` and open a pull request. `pnpm test` checks
   every post (slug, lengths, dates) and fails on a broken one.

## Before a post is published

A post is public text from the business, so it follows the same rules as the rest of the site:

- No medical or treatment advice, no clinic recommendations or rankings, no promised outcomes.
- No statement that is not already among the approved service facts or confirmed by the owner or the lawyer
  (see `docs/site-copy-todo.md`).
- The two sample posts are placeholders only. Delete them, or keep them as drafts, once real posts exist.

## Later

The sprint plan's goal is publishing from the panel. That needs a `blog_posts` table and a panel editor like
the site pages one. The public pages read posts only through `src/lib/blog/index.ts`, so moving the source to
the database changes that module and nothing else.

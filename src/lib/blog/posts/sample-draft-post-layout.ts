import type { BlogPost } from "../types";

// SAMPLE ONLY. A placeholder that shows how a post is written and laid out. It is a draft, so it is never
// shown on the live site. Replace the text (and get it approved, see docs/blog.md) before publishing.
export const post: BlogPost = {
  slug: "sample-draft-post-layout",
  title: "Sample draft: how a blog post is laid out",
  description:
    "Placeholder post that shows the headings, lists and links that a blog post can use. Not for publication.",
  status: "draft",
  publishedAt: "2026-12-04",
  body: `This is placeholder text. It shows the layout of a blog post and says nothing about clinics, treatments, prices or the law. Replace all of it before you publish.

## A section heading

A paragraph can hold **bold text** and a [link to another site](https://example.com). Keep paragraphs short so they read well on a phone.

### A smaller heading

- A list item.
- Another list item.
- A third list item.

## Before you publish

- Rewrite the title, description and body.
- Check every statement against the approved service facts.
- Change the status from "draft" to "published".`,
};

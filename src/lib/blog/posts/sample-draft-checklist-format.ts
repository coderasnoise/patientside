import type { BlogPost } from "../types";

// SAMPLE ONLY. A second placeholder so the blog list can be seen with more than one post. Never shown on
// the live site while it is a draft.
export const post: BlogPost = {
  slug: "sample-draft-checklist-format",
  title: "Sample draft: a post written as a checklist",
  description:
    "Placeholder post that shows a checklist-style article. The text is filler and must be replaced before it is published.",
  status: "draft",
  publishedAt: "2026-12-03",
  body: `Placeholder text. A checklist post starts with one short paragraph that says who the post is for.

## Checklist

- First item to check.
- Second item to check.
- Third item to check.

## What to do next

End with one clear next step, for example a link to the packages page on this site.`,
};

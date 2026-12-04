import { formatPostDate, readingMinutes, type BlogPost } from "@/lib/blog";

// Date, reading time and a draft badge (drafts only ever render in local development).
export function PostMeta({ post }: { post: BlogPost }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-blue-900/70">
      {post.status === "draft" ? (
        <span className="rounded-full border border-gold-300 bg-gold-100 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-gold-800">
          Draft
        </span>
      ) : null}
      <time dateTime={post.publishedAt}>{formatPostDate(post.publishedAt)}</time>
      <span aria-hidden="true">·</span>
      <span>{readingMinutes(post.body)} min read</span>
    </p>
  );
}

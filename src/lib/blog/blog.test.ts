import { describe, expect, it } from "vitest";
import { allSlugs, draftsVisible, formatPostDate, getPost, listPosts, readingMinutes } from "./index";
import { ALL_POSTS } from "./posts";
import type { BlogPost } from "./types";
import { validatePosts } from "./validate";

const base: BlogPost = {
  slug: "a-valid-post",
  title: "A valid post title",
  description: "A description that is long enough to pass the fifty character minimum.",
  status: "published",
  publishedAt: "2027-01-10",
  body: "Body text.",
};

describe("the real posts", () => {
  it("are all valid", () => {
    expect(validatePosts(ALL_POSTS)).toEqual([]);
  });

  it("include at least one post so the dynamic route can be pre-rendered", () => {
    expect(allSlugs().length).toBeGreaterThan(0);
  });

  it("keep every sample post as a draft", () => {
    for (const p of ALL_POSTS.filter((p) => p.slug.startsWith("sample-"))) expect(p.status).toBe("draft");
  });
});

describe("validatePosts", () => {
  it("rejects bad slugs, duplicates, short text and bad dates", () => {
    const errors = validatePosts([
      { ...base, slug: "Bad Slug" },
      base,
      base,
      { ...base, slug: "short", title: "Short", description: "Too short" },
      { ...base, slug: "dates", publishedAt: "2027-02-30" },
      { ...base, slug: "order", updatedAt: "2027-01-01" },
      { ...base, slug: "empty", body: "  " },
    ]);
    expect(errors.join("\n")).toMatch(/Bad Slug: slug must/);
    expect(errors.join("\n")).toMatch(/a-valid-post: slug is used twice/);
    expect(errors.join("\n")).toMatch(/short: title must/);
    expect(errors.join("\n")).toMatch(/short: description must/);
    expect(errors.join("\n")).toMatch(/dates: publishedAt must/);
    expect(errors.join("\n")).toMatch(/order: updatedAt is before publishedAt/);
    expect(errors.join("\n")).toMatch(/empty: body is empty/);
  });
});

describe("listPosts and getPost", () => {
  const posts: BlogPost[] = [
    { ...base, slug: "older", publishedAt: "2027-01-01" },
    { ...base, slug: "draft", status: "draft", publishedAt: "2027-03-01" },
    { ...base, slug: "newer", publishedAt: "2027-02-01" },
  ];

  it("hide drafts unless asked and sort newest first", () => {
    expect(listPosts({ includeDrafts: false }, posts).map((p) => p.slug)).toEqual(["newer", "older"]);
    expect(listPosts({ includeDrafts: true }, posts).map((p) => p.slug)).toEqual(["draft", "newer", "older"]);
  });

  it("never return a draft in production", () => {
    expect(getPost("draft", { includeDrafts: false }, posts)).toBeNull();
    expect(getPost("draft", { includeDrafts: true }, posts)?.slug).toBe("draft");
    expect(getPost("missing", { includeDrafts: true }, posts)).toBeNull();
  });

  it("show drafts only in local development", () => {
    expect(draftsVisible("development")).toBe(true);
    expect(draftsVisible("production")).toBe(false);
    expect(draftsVisible("test")).toBe(false);
    expect(draftsVisible(undefined)).toBe(false);
  });
});

describe("helpers", () => {
  it("formats dates in UTC", () => {
    expect(formatPostDate("2026-12-04")).toBe("4 December 2026");
  });

  it("estimates reading time with a one minute floor", () => {
    expect(readingMinutes("one two")).toBe(1);
    expect(readingMinutes(Array(1000).fill("w").join(" "))).toBe(5);
  });
});

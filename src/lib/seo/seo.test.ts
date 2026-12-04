import { describe, expect, it } from "vitest";
import type { BlogPost } from "@/lib/blog";
import { blogPostingJsonLd, breadcrumbJsonLd, organizationJsonLd, serializeJsonLd } from "./jsonld";
import { buildSitemap, PRIVATE_PATHS } from "./sitemap";
import { absoluteUrl, siteOrigin } from "./url";

const post = (slug: string, status: BlogPost["status"], publishedAt: string, updatedAt?: string): BlogPost => ({
  slug,
  title: `Title for ${slug}`,
  description: "A description that is long enough to pass the fifty character minimum.",
  status,
  publishedAt,
  updatedAt,
  body: "Body.",
});

describe("siteOrigin", () => {
  it("prefers NEXT_PUBLIC_SITE_URL and strips paths and trailing slashes", () => {
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "https://example.com/" })).toBe("https://example.com");
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: " https://example.com/x " })).toBe("https://example.com");
  });

  it("falls back to the Vercel production domain, then localhost", () => {
    expect(siteOrigin({ VERCEL_PROJECT_PRODUCTION_URL: "patientside.vercel.app" })).toBe(
      "https://patientside.vercel.app",
    );
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "not a url" })).toBe("http://localhost:3000");
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "javascript:alert(1)" })).toBe("http://localhost:3000");
    expect(siteOrigin({})).toBe("http://localhost:3000");
  });

  it("builds absolute URLs", () => {
    expect(absoluteUrl("/blog", "https://example.com")).toBe("https://example.com/blog");
  });
});

describe("buildSitemap", () => {
  const origin = "https://example.com";

  it("lists the public pages and never a private one", () => {
    const urls = buildSitemap(origin, { posts: [], pages: [] }).map((e) => e.url);
    expect(urls).toEqual(["https://example.com/", "https://example.com/packages", "https://example.com/faq"]);
    for (const url of urls) for (const p of PRIVATE_PATHS) expect(new URL(url).pathname.startsWith(p)).toBe(false);
  });

  it("adds the blog only when a post is published, and never drafts", () => {
    const entries = buildSitemap(origin, {
      posts: [post("live", "published", "2027-01-01", "2027-01-05"), post("hidden", "draft", "2027-02-01")],
      pages: [{ slug: "terms", updatedAt: "2026-12-01T10:00:00Z" }],
    });
    const urls = entries.map((e) => e.url);
    expect(urls).toContain("https://example.com/blog");
    expect(urls).toContain("https://example.com/blog/live");
    expect(urls).not.toContain("https://example.com/blog/hidden");
    expect(urls).toContain("https://example.com/p/terms");
    expect(entries.find((e) => e.url.endsWith("/blog"))?.lastModified).toBe("2027-01-05");
  });
});

describe("structured data", () => {
  it("describes the organization without ratings or claims", () => {
    const org = organizationJsonLd("https://example.com");
    expect(org["@type"]).toBe("Organization");
    expect(JSON.stringify(org)).not.toMatch(/aggregateRating|review/i);
  });

  it("builds a BlogPosting with dates and canonical URL", () => {
    const data = blogPostingJsonLd("https://example.com", post("live", "published", "2027-01-01"));
    expect(data).toMatchObject({
      "@type": "BlogPosting",
      url: "https://example.com/blog/live",
      datePublished: "2027-01-01",
      dateModified: "2027-01-01",
    });
  });

  it("numbers breadcrumb items from one", () => {
    const data = breadcrumbJsonLd("https://example.com", [
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
    ]);
    expect(data.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://example.com/" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://example.com/blog" },
    ]);
  });

  it("cannot close the script tag", () => {
    expect(serializeJsonLd({ a: "</script><script>" })).not.toContain("<");
  });
});

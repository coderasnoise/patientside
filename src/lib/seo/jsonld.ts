import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site/config";

// Structured data (schema.org JSON-LD) builders. They only restate what the page already shows: no
// ratings, reviews, prices or claims that are not visible on the page.

type Thing = Record<string, unknown> & { "@context"?: "https://schema.org"; "@type": string };

export function organizationJsonLd(origin: string): Thing {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: SITE_NAME,
    url: `${origin}/`,
    logo: `${origin}/brand/logo-descriptor.svg`,
    description: SITE_DESCRIPTION,
  };
}

export function websiteJsonLd(origin: string): Thing {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: SITE_NAME,
    url: `${origin}/`,
    inLanguage: "en",
    publisher: { "@id": `${origin}/#organization` },
  };
}

export function breadcrumbJsonLd(origin: string, items: { name: string; path: string }[]): Thing {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: new URL(item.path, `${origin}/`).href,
    })),
  };
}

// JSON for a <script type="application/ld+json"> tag. '<' is escaped so that text can never close the tag.
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function blogJsonLd(origin: string, posts: { slug: string; title: string; publishedAt: string }[]): Thing {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${origin}/blog#blog`,
    name: `${SITE_NAME} blog`,
    url: `${origin}/blog`,
    inLanguage: "en",
    publisher: { "@id": `${origin}/#organization` },
    blogPost: posts.map((p) => ({
      "@type": "BlogPosting",
      headline: p.title,
      url: `${origin}/blog/${p.slug}`,
      datePublished: p.publishedAt,
    })),
  };
}

export function blogPostingJsonLd(
  origin: string,
  post: { slug: string; title: string; description: string; publishedAt: string; updatedAt?: string },
): Thing {
  const url = `${origin}/blog/${post.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    mainEntityOfPage: url,
    url,
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt ?? post.publishedAt,
    inLanguage: "en",
    // Posts are written by the business, not by a named person; no author credentials are claimed.
    author: { "@id": `${origin}/#organization` },
    publisher: { "@id": `${origin}/#organization` },
  };
}

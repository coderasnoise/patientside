// The public origin used for canonical URLs, Open Graph, the sitemap and robots.txt.
// Unlike getSiteUrl() (which payments need and which throws), this never throws: metadata must render on
// preview deployments and in local builds too. Order: NEXT_PUBLIC_SITE_URL, then the Vercel production
// domain, then localhost.
type Source = {
  NEXT_PUBLIC_SITE_URL?: string;
  VERCEL_PROJECT_PRODUCTION_URL?: string;
};

export function siteOrigin(
  source: Source = {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  },
): string {
  const explicit = parseOrigin(source.NEXT_PUBLIC_SITE_URL);
  if (explicit) return explicit;
  const vercel = source.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) {
    const parsed = parseOrigin(`https://${vercel}`);
    if (parsed) return parsed;
  }
  return "http://localhost:3000";
}

function parseOrigin(raw: string | undefined): string | null {
  const v = raw?.trim();
  if (!v) return null;
  try {
    const url = new URL(v);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

// Absolute URL for a site path ("/blog" -> "https://example.com/blog").
export function absoluteUrl(path: string, origin: string = siteOrigin()): string {
  return new URL(path, `${origin}/`).href;
}

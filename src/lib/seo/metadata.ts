import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site/config";

type OpenGraph = NonNullable<Metadata["openGraph"]>;

// The site-wide social card (src/app/opengraph-image.tsx). A page that sets its own openGraph loses the
// file-based image of a parent segment, so it is named here. A segment with its own opengraph-image file
// (blog posts) still gets that one: file-based metadata wins over this config.
export const DEFAULT_OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE_NAME} social card` };

// A page's Open Graph block. Next replaces (does not merge) the root layout's openGraph when a page sets
// its own, so the site-wide fields are repeated here.
export function pageOpenGraph({
  title,
  description,
  path,
  type = "website",
  extra,
  ownImage = false,
}: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  extra?: { publishedTime?: string; modifiedTime?: string };
  // true when the page's segment has its own opengraph-image file.
  ownImage?: boolean;
}): OpenGraph {
  return {
    siteName: SITE_NAME,
    locale: "en_GB",
    type,
    title,
    description,
    url: path,
    ...(ownImage ? {} : { images: [DEFAULT_OG_IMAGE] }),
    ...extra,
  } as OpenGraph;
}

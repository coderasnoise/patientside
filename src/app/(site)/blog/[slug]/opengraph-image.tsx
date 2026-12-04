import { allSlugs, getPost } from "@/lib/blog";
import { OG_SIZE, renderOgImage } from "@/lib/seo/og-image";
import { SITE_NAME } from "@/lib/site/config";

export const alt = `${SITE_NAME} blog article`;
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return allSlugs().map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  return renderOgImage({ kicker: "Blog", title: post?.title ?? SITE_NAME });
}

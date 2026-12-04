import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/ssr";
import { PostMeta } from "@/components/blog/post-meta";
import { RichText } from "@/components/content/rich-text";
import { focusRing, primaryCta } from "@/components/site/ui";
import { allSlugs, getPost } from "@/lib/blog";
import { blogPostingJsonLd, breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { pageOpenGraph } from "@/lib/seo/metadata";
import { siteOrigin } from "@/lib/seo/url";
import { NON_MEDICAL_DISCLAIMER, pageTitle } from "@/lib/site/config";

type Params = Promise<{ slug: string }>;

// Every post, drafts included: Cache Components needs at least one entry, and drafts render as 404s
// outside local development.
export function generateStaticParams() {
  return allSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return { title: pageTitle("Page not found"), robots: { index: false, follow: false } };
  const path = `/blog/${post.slug}`;
  return {
    title: pageTitle(post.title),
    description: post.description,
    alternates: { canonical: path },
    openGraph: pageOpenGraph({
      type: "article",
      ownImage: true,
      path,
      title: post.title,
      description: post.description,
      extra: { publishedTime: post.publishedAt, modifiedTime: post.updatedAt ?? post.publishedAt },
    }),
    ...(post.status === "draft" ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function BlogPostPage({ params }: { params: Params }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const origin = siteOrigin();
  const jsonLd = [
    blogPostingJsonLd(origin, post),
    breadcrumbJsonLd(origin, [
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
      { name: post.title, path: `/blog/${post.slug}` },
    ]),
  ];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 pb-12 pt-12 sm:px-6 sm:pt-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <nav aria-label="Breadcrumb">
        <Link
          href="/blog"
          className={`inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-medium text-blue-900/70 transition-colors duration-300 ease-brand hover:text-blue-900 ${focusRing}`}
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          All articles
        </Link>
      </nav>
      <article className="flex flex-col gap-8 rounded-3xl border border-blue-900/10 bg-white p-6 sm:p-12">
        <header className="flex flex-col gap-4 border-b border-blue-900/10 pb-8">
          <p className="caption-3 text-gold-700">Blog</p>
          <h1 className="heading-4 text-balance text-blue-900 sm:heading-3">{post.title}</h1>
          <p className="text-pretty text-lg text-blue-900/75">{post.description}</p>
          <PostMeta post={post} />
        </header>
        <RichText body={post.body} />
        <p className="border-t border-blue-900/10 pt-6 text-sm text-blue-900/70">{NON_MEDICAL_DISCLAIMER}</p>
      </article>
      <div className="flex flex-col items-start gap-4 rounded-3xl border border-gold-200 bg-gold-100 p-6 text-blue-900 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <p className="heading-6">Want help preparing?</p>
        <Link href="/packages" className={primaryCta}>
          View packages
        </Link>
      </div>
    </main>
  );
}

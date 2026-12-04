import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/ssr";
import { PostMeta } from "@/components/blog/post-meta";
import { PageIntro } from "@/components/site/page-intro";
import { focusRing, primaryCta } from "@/components/site/ui";
import { listPosts } from "@/lib/blog";
import { blogJsonLd, breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { pageOpenGraph } from "@/lib/seo/metadata";
import { siteOrigin } from "@/lib/seo/url";
import { pageTitle, SITE_NAME } from "@/lib/site/config";

const DESCRIPTION = `Articles from ${SITE_NAME} for people abroad who are considering a clinic: what to ask, what to check and how our consultancy works.`;

export function generateMetadata(): Metadata {
  const hasPosts = listPosts().length > 0;
  return {
    title: pageTitle("Blog"),
    description: DESCRIPTION,
    alternates: { canonical: "/blog" },
    openGraph: pageOpenGraph({ title: pageTitle("Blog"), description: DESCRIPTION, path: "/blog" }),
    // An empty list has nothing worth indexing yet.
    ...(hasPosts ? {} : { robots: { index: false, follow: true } }),
  };
}

export default function BlogIndex() {
  const posts = listPosts();
  const origin = siteOrigin();
  const jsonLd = [
    blogJsonLd(origin, posts),
    breadcrumbJsonLd(origin, [
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
    ]),
  ];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-4 pb-12 pt-12 sm:px-6 sm:pt-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PageIntro kicker="Blog" title="Notes before you choose a clinic">
        <p className="text-pretty text-lg text-blue-900/75">
          Short articles on what to ask and what to check. We do not give medical advice or recommend clinics.
        </p>
      </PageIntro>

      {posts.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-3xl border border-blue-900/10 bg-white p-6 sm:p-10">
          <h2 className="heading-6 text-blue-900">No articles yet</h2>
          <p className="text-pretty text-base text-blue-900/70">
            The first articles are being written. Until then, the FAQ answers the most common questions.
          </p>
          <Link href="/faq" className={primaryCta}>
            Read the FAQ
          </Link>
        </div>
      ) : (
        <ol className="flex flex-col gap-4">
          {posts.map((post) => (
            <li key={post.slug}>
              <article className="group relative flex flex-col gap-3 rounded-3xl border border-blue-900/10 bg-white p-6 transition-[border-color,transform] duration-500 ease-brand hover:-translate-y-0.5 hover:border-blue-900/20 sm:p-8">
                <PostMeta post={post} />
                <h2 className="heading-6 text-balance text-blue-900 sm:text-2xl">
                  <Link
                    href={`/blog/${post.slug}`}
                    className={`rounded-md after:absolute after:inset-0 after:rounded-3xl after:content-[''] ${focusRing}`}
                  >
                    {post.title}
                  </Link>
                </h2>
                <p className="text-pretty text-base text-blue-900/70">{post.description}</p>
                <span
                  aria-hidden="true"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700"
                >
                  Read the article
                  <ArrowRight
                    size={16}
                    weight="bold"
                    className="transition-transform duration-300 ease-brand group-hover:translate-x-0.5"
                  />
                </span>
              </article>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

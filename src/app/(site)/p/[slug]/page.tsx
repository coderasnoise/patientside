import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { linkClass } from "@/components/auth/ui";
import { RichText } from "@/components/content/rich-text";
import { getPublishedPage } from "@/lib/content/public";
import { isValidSlug } from "@/lib/content/validation";
import { pageTitle, SITE_NAME } from "@/lib/site/config";

type Params = Promise<{ slug: string }>;

const MISSING: Metadata = { title: pageTitle("Page not found"), robots: { index: false, follow: false } };

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return MISSING;
  try {
    const page = await getPublishedPage(slug);
    return page ? { title: pageTitle(page.title), alternates: { canonical: `/p/${page.slug}` } } : MISSING;
  } catch {
    return { title: SITE_NAME, robots: { index: false, follow: false } };
  }
}

async function PageContent({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  // A database error throws and shows the error boundary; it is never cached as "not found".
  const page = await getPublishedPage(slug);
  if (!page) notFound();
  return (
    <article className="flex flex-col gap-8 rounded-3xl border border-blue-900/10 bg-white p-6 sm:p-12">
      <h1 className="heading-4 text-balance text-blue-900 sm:heading-3">{page.title}</h1>
      <RichText body={page.body} />
    </article>
  );
}

export default function PublicPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pb-12 pt-12 sm:px-6 sm:pt-20">
      <Suspense fallback={<div aria-busy="true" aria-label="Loading" className="h-96 rounded-3xl border border-blue-900/10 bg-white motion-safe:animate-pulse" />}>
        <PageContent params={params} />
      </Suspense>
      <p className="text-sm text-blue-900/80">
        <Link href="/" className={linkClass}>
          Back to home
        </Link>
      </p>
    </main>
  );
}

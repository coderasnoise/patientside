import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { linkClass } from "@/components/auth/ui";
import { RichText } from "@/components/content/rich-text";
import { getPublishedPage } from "@/lib/content/public";
import { isValidSlug } from "@/lib/content/validation";

type Params = Promise<{ slug: string }>;

const MISSING: Metadata = { title: "Page not found | Patientside", robots: { index: false, follow: false } };

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return MISSING;
  try {
    const page = await getPublishedPage(slug);
    return page ? { title: `${page.title} | Patientside` } : MISSING;
  } catch {
    return { title: "Patientside" };
  }
}

async function PageContent({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  // A database error throws and shows the error boundary; it is never cached as "not found".
  const page = await getPublishedPage(slug);
  if (!page) notFound();
  return (
    <article className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">{page.title}</h1>
      <RichText body={page.body} />
    </article>
  );
}

export default function PublicPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <Suspense fallback={<p className="text-base text-zinc-800 dark:text-zinc-200">Loading...</p>}>
        <PageContent params={params} />
      </Suspense>
      <p className="text-sm text-zinc-800 dark:text-zinc-200">
        <Link href="/" className={linkClass}>
          Back to home
        </Link>
      </p>
    </main>
  );
}

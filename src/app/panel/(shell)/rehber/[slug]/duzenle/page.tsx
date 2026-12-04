import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HandbookDeleteForm, HandbookForm } from "@/components/panel/handbook-form";
import { PageHeading, PanelMessage } from "@/components/panel/ui";
import { getArticleBySlug, listArticles, type HandbookArticle } from "@/lib/handbook/data";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Maddeyi düzenle | Patientside Panel" };

async function Edit({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  let article: HandbookArticle | null;
  let categories: string[];
  try {
    const db = await createClient();
    [article, categories] = await Promise.all([
      getArticleBySlug(db, slug),
      listArticles(db).then((all) => [...new Set(all.map((a) => a.category))]),
    ]);
  } catch {
    return <PanelMessage kind="error">Madde yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (!article) notFound();
  return (
    <>
      <HandbookForm
        mode="edit"
        submitLabel="Kaydet"
        categories={categories}
        initial={{
          slug: article.slug,
          title: article.title,
          category: article.category,
          summary: article.summary,
          body: article.body,
          published: article.published,
        }}
      />
      <HandbookDeleteForm slug={article.slug} title={article.title} />
    </>
  );
}

export default function EditHandbookArticle({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>Maddeyi düzenle</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        <Link href="/panel/rehber" className="underline underline-offset-2">Rehbere dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Edit params={params} />
      </Suspense>
    </div>
  );
}

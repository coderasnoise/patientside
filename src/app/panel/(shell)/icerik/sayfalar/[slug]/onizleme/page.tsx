import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RichText } from "@/components/content/rich-text";
import { PageHeading, PanelMessage, panelCardClass } from "@/components/panel/ui";
import { getPageBySlug, type AdminPage } from "@/lib/content/admin";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Önizleme | Patientside Panel" };

// Reads the saved page with the admin's own session (drafts included) and renders it with the same
// renderer as the public /p/[slug] page.
async function Preview({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  let page: AdminPage | null;
  try {
    page = await getPageBySlug(await createClient(), slug);
  } catch {
    return <PanelMessage kind="error">Sayfa yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (!page) notFound();
  return (
    <>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        {page.published ? "Bu sayfa yayında." : "Bu sayfa taslak: sitede görünmez."}{" "}
        <Link href={`/panel/icerik/sayfalar/${page.slug}`} className="underline underline-offset-2">Düzenle</Link>
      </p>
      <article lang="en" className={`${panelCardClass} flex flex-col gap-4`}>
        <h2 className="break-words text-2xl font-semibold text-zinc-900 dark:text-zinc-50">{page.title}</h2>
        <RichText body={page.body} />
      </article>
    </>
  );
}

export default function PreviewPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeading>Önizleme</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        <Link href="/panel/icerik/sayfalar" className="underline underline-offset-2">Listeye dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Preview params={params} />
      </Suspense>
    </div>
  );
}

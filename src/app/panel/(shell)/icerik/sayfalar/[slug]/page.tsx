import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageForm } from "@/components/panel/page-form";
import { PageHeading, PanelMessage } from "@/components/panel/ui";
import { getPageBySlug, type AdminPage } from "@/lib/content/admin";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Sayfayı düzenle | Patientside Panel" };

async function EditPage({ params }: { params: Promise<{ slug: string }> }) {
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
      {page.published ? (
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Yayında: <Link href={`/p/${page.slug}`} className="underline underline-offset-2">/p/{page.slug}</Link>
        </p>
      ) : null}
      <PageForm
        mode="edit"
        submitLabel="Kaydet"
        initial={{ slug: page.slug, title: page.title, body: page.body, published: page.published }}
      />
    </>
  );
}

export default function EditPageAdmin({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>Sayfayı düzenle</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        <Link href="/panel/icerik/sayfalar" className="underline underline-offset-2">Listeye dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <EditPage params={params} />
      </Suspense>
    </div>
  );
}

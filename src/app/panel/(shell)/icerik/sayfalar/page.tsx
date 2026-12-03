import Link from "next/link";
import { Suspense } from "react";
import { PageHeading, PanelMessage, panelButtonClass, panelCardClass } from "@/components/panel/ui";
import { listPages, type AdminPage } from "@/lib/content/admin";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Sayfa metinleri | Patientside Panel" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

async function PageRows() {
  await requireAdmin();
  let pages: AdminPage[];
  try {
    pages = await listPages(await createClient());
  } catch {
    return <PanelMessage kind="error">Sayfalar yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (pages.length === 0) {
    return <p className="text-base text-zinc-700 dark:text-zinc-300">Henüz sayfa yok.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {pages.map((p) => (
        <li key={p.slug} className={`${panelCardClass} flex flex-col gap-2`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">{p.title}</h2>
            <span
              className={`rounded-md border px-2 py-0.5 text-sm ${
                p.published
                  ? "border-green-700 text-green-900 dark:border-green-400 dark:text-green-200"
                  : "border-zinc-500 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              {p.published ? "Yayında" : "Taslak"}
            </span>
          </div>
          <p className="break-all text-sm text-zinc-700 dark:text-zinc-300">/p/{p.slug}</p>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Son güncelleme: {dateFormat.format(new Date(p.updatedAt))}
          </p>
          <p className="flex flex-wrap gap-4 text-sm font-medium">
            <Link href={`/panel/icerik/sayfalar/${p.slug}`} aria-label={`${p.title} sayfasını düzenle`}
              className="text-blue-800 underline underline-offset-2 dark:text-blue-300">
              Düzenle
            </Link>
            <Link href={`/panel/icerik/sayfalar/${p.slug}/onizleme`} aria-label={`${p.title} sayfasını önizle`}
              className="text-blue-800 underline underline-offset-2 dark:text-blue-300">
              Önizleme
            </Link>
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function PagesAdminPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeading>Sayfa metinleri</PageHeading>
      <Link href="/panel/icerik/sayfalar/yeni" className={`${panelButtonClass} sm:self-start`}>
        Yeni sayfa
      </Link>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <PageRows />
      </Suspense>
    </div>
  );
}

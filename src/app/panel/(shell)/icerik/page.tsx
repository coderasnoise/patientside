import Link from "next/link";
import { Suspense } from "react";
import { PageHeading, panelCardClass } from "@/components/panel/ui";
import { requireAdmin } from "@/lib/staff/context";

export const metadata = { title: "İçerik | Patientside Panel" };

async function Links() {
  await requireAdmin();
  const link =
    "text-lg font-semibold text-blue-800 underline underline-offset-2 hover:text-blue-900 dark:text-gold-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700";
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      <li className={`${panelCardClass} flex flex-col gap-2`}>
        <Link href="/panel/icerik/paketler" className={link}>Paketler ve fiyatlar</Link>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Paket ekleyin, adı, açıklamayı, süreyi ve GBP / EUR / TRY fiyatlarını düzenleyin.
        </p>
      </li>
      <li className={`${panelCardClass} flex flex-col gap-2`}>
        <Link href="/panel/icerik/sayfalar" className={link}>Sayfa metinleri</Link>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Sitede /p/ adresinde yayınlanan sayfaları (ör. gizlilik, koşullar) yazın ve yayınlayın.
        </p>
      </li>
    </ul>
  );
}

export default function ContentPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeading>İçerik</PageHeading>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Links />
      </Suspense>
    </div>
  );
}

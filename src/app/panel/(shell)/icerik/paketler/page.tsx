import Link from "next/link";
import { Suspense } from "react";
import { PageHeading, PanelMessage, panelButtonClass, panelCardClass } from "@/components/panel/ui";
import { CURRENCIES, formatMoney } from "@/lib/money";
import { listAllPackages, type AdminPackage } from "@/lib/packages/admin";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Paketler | Patientside Panel" };

async function PackageRows() {
  await requireAdmin();
  let packages: AdminPackage[];
  try {
    packages = await listAllPackages(await createClient());
  } catch {
    return <PanelMessage kind="error">Paketler yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (packages.length === 0) {
    return <p className="text-base text-zinc-700 dark:text-zinc-300">Henüz paket yok.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {packages.map((p) => (
        <li key={p.id} className={`${panelCardClass} flex flex-col gap-2`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">{p.name}</h2>
            <span
              className={`rounded-md border px-2 py-0.5 text-sm ${
                p.active
                  ? "border-green-700 text-green-900 dark:border-green-400 dark:text-green-200"
                  : "border-zinc-500 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              {p.active ? "Aktif" : "Pasif"}
            </span>
          </div>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">Süre: {p.durationDays} gün</p>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Fiyatlar:{" "}
            {CURRENCIES.map((c) => (p.prices[c] === undefined ? null : formatMoney(p.prices[c], c, "tr-TR")))
              .filter(Boolean)
              .join(" · ") || "yok"}
          </p>
          <Link
            href={`/panel/icerik/paketler/${p.id}`}
            aria-label={`${p.name} paketini düzenle`}
            className="self-start text-sm font-medium text-blue-800 underline underline-offset-2 dark:text-gold-300"
          >
            Düzenle
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function PackagesAdminPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeading>Paketler</PageHeading>
      <Link href="/panel/icerik/paketler/yeni" className={`${panelButtonClass} sm:self-start`}>
        Yeni paket
      </Link>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <PackageRows />
      </Suspense>
    </div>
  );
}

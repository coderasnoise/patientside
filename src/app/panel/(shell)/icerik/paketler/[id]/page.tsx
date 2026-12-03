import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PackageForm } from "@/components/panel/package-form";
import { PageHeading, PanelMessage } from "@/components/panel/ui";
import { CURRENCIES, minorToInput, type CurrencyCode } from "@/lib/money";
import { getPackageForEdit, type AdminPackage } from "@/lib/packages/admin";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Paketi düzenle | Patientside Panel" };

async function EditPackage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  let pkg: AdminPackage | null;
  try {
    pkg = await getPackageForEdit(await createClient(), id);
  } catch {
    return <PanelMessage kind="error">Paket yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (!pkg) notFound();
  const prices = Object.fromEntries(
    CURRENCIES.map((c) => [c, pkg.prices[c] === undefined ? "" : minorToInput(pkg.prices[c])]),
  ) as Record<CurrencyCode, string>;
  return (
    <PackageForm
      packageId={pkg.id}
      submitLabel="Kaydet"
      initial={{
        name: pkg.name,
        description: pkg.description ?? "",
        durationDays: String(pkg.durationDays),
        active: pkg.active,
        prices,
      }}
    />
  );
}

export default function EditPackagePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>Paketi düzenle</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        <Link href="/panel/icerik/paketler" className="underline underline-offset-2">Listeye dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <EditPackage params={params} />
      </Suspense>
    </div>
  );
}

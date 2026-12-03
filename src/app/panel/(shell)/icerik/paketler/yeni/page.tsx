import Link from "next/link";
import { Suspense } from "react";
import { PackageForm } from "@/components/panel/package-form";
import { PageHeading } from "@/components/panel/ui";
import { requireAdmin } from "@/lib/staff/context";

export const metadata = { title: "Yeni paket | Patientside Panel" };

async function NewPackage() {
  await requireAdmin();
  return (
    <PackageForm
      submitLabel="Paketi oluştur"
      initial={{ name: "", description: "", durationDays: "30", active: false, prices: { GBP: "", EUR: "", TRY: "" } }}
    />
  );
}

export default function NewPackagePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>Yeni paket</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        Yeni paket pasif başlar. Fiyatları girdikten sonra &quot;Aktif&quot; işaretleyerek satışa açın.{" "}
        <Link href="/panel/icerik/paketler" className="underline underline-offset-2">Listeye dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <NewPackage />
      </Suspense>
    </div>
  );
}

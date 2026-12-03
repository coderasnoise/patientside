import Link from "next/link";
import { Suspense } from "react";
import { PageForm } from "@/components/panel/page-form";
import { PageHeading } from "@/components/panel/ui";
import { requireAdmin } from "@/lib/staff/context";

export const metadata = { title: "Yeni sayfa | Patientside Panel" };

async function NewPage() {
  await requireAdmin();
  return <PageForm mode="create" submitLabel="Sayfayı oluştur" initial={{ slug: "", title: "", body: "", published: false }} />;
}

export default function NewPageAdmin() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>Yeni sayfa</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        <Link href="/panel/icerik/sayfalar" className="underline underline-offset-2">Listeye dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <NewPage />
      </Suspense>
    </div>
  );
}

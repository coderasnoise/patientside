import Link from "next/link";
import { Suspense } from "react";
import { HandbookForm } from "@/components/panel/handbook-form";
import { PageHeading } from "@/components/panel/ui";
import { listArticles } from "@/lib/handbook/data";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Yeni madde | Patientside Panel" };

async function NewArticle() {
  await requireAdmin();
  let categories: string[] = [];
  try {
    categories = [...new Set((await listArticles(await createClient())).map((a) => a.category))];
  } catch {
    categories = []; // only the suggestions are missing; the form still works
  }
  return (
    <HandbookForm
      mode="create"
      submitLabel="Maddeyi oluştur"
      categories={categories}
      initial={{ slug: "", title: "", category: "", summary: "", body: "", published: false }}
    />
  );
}

export default function NewHandbookArticle() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>Yeni madde</PageHeading>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        <Link href="/panel/rehber" className="underline underline-offset-2">Rehbere dön</Link>
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <NewArticle />
      </Suspense>
    </div>
  );
}

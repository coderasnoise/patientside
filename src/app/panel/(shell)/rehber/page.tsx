import Link from "next/link";
import { Suspense } from "react";
import { HandbookResults, HandbookSearchForm } from "@/components/panel/handbook";
import { PageHeading, PanelMessage, panelButtonClass } from "@/components/panel/ui";
import { listArticles, type HandbookArticle } from "@/lib/handbook/data";
import { normalizeQuery } from "@/lib/handbook/search";
import { requireStaff } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Rehber | Patientside Panel" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const muted = "text-zinc-700 dark:text-zinc-300";

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  let articles: HandbookArticle[];
  try {
    articles = await listArticles(await createClient());
  } catch {
    return <PanelMessage kind="error">Rehber yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  return (
    <HandbookResults
      articles={articles}
      query={normalizeQuery(sp.q)}
      isAdmin={staff.role === "admin"}
      deleted={sp.bildirim === "silindi"}
    />
  );
}

async function SearchForm({ searchParams }: { searchParams: SearchParams }) {
  const q = normalizeQuery((await searchParams).q);
  return <HandbookSearchForm query={q} />;
}

async function AdminActions() {
  const staff = await requireStaff();
  if (staff.role !== "admin") return null;
  return (
    <Link href="/panel/rehber/yeni" className={`${panelButtonClass} sm:self-start`}>
      Yeni madde
    </Link>
  );
}

export default function HandbookPage({ searchParams }: { searchParams: SearchParams }) {
  const loading = <p className={`text-base ${muted}`}>Yükleniyor...</p>;
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <PageHeading>Rehber</PageHeading>
          <p className={`max-w-2xl text-base ${muted}`}>
            Hastalarla konuşurken işinize yarayacak bilgiler: ne söylenir, nasıl yapılır, nereye bakılır.
          </p>
        </div>
        <Suspense fallback={null}>
          <AdminActions />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <SearchForm searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={loading}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HandbookArticleView } from "@/components/panel/handbook";
import { PanelMessage } from "@/components/panel/ui";
import { getArticleBySlug, type HandbookArticle } from "@/lib/handbook/data";
import { requireStaff } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Rehber | Patientside Panel" };

const muted = "text-zinc-700 dark:text-zinc-300";

async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const staff = await requireStaff();
  const { slug } = await params;
  let article: HandbookArticle | null;
  try {
    // RLS: an employee never receives a draft, so a draft's address is a 404 for them.
    article = await getArticleBySlug(await createClient(), slug);
  } catch {
    return <PanelMessage kind="error">Madde yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (!article) notFound();
  return <HandbookArticleView article={article} isAdmin={staff.role === "admin"} />;
}

export default function HandbookArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className={`text-sm ${muted}`}>
        <Link href="/panel/rehber" className="underline underline-offset-2">Rehbere dön</Link>
      </p>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Article params={params} />
      </Suspense>
    </div>
  );
}

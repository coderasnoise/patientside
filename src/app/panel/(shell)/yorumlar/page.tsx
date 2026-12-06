import Link from "next/link";
import { Suspense } from "react";
import { ReviewModerationList } from "@/components/panel/reviews";
import { PageHeading, PanelMessage, panelFocusRing } from "@/components/panel/ui";
import { listReviewsForAdmin, type AdminReview } from "@/lib/reviews/data";
import {
  moderationDoneMessage,
  REVIEW_STATUSES,
  STATUS_LABELS,
  statusFromParam,
  statusParam,
  type ReviewStatus,
} from "@/lib/reviews/moderation";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Yorumlar | Patientside Panel" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const muted = "text-zinc-700 dark:text-zinc-300";

function Tabs({ current }: { current: ReviewStatus }) {
  return (
    <nav aria-label="Yorum durumu" className="flex flex-wrap gap-2">
      {REVIEW_STATUSES.map((s) => {
        const active = s === current;
        return (
          <Link
            key={s}
            href={`/panel/yorumlar?durum=${statusParam(s)}`}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-base font-semibold ${panelFocusRing} ${
              active
                ? "border-blue-700 bg-blue-700 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-blue-950"
                : "border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-transparent dark:text-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            {STATUS_LABELS[s]}
          </Link>
        );
      })}
    </nav>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin({ path: "/panel/yorumlar", next: "/panel/yorumlar" });
  const sp = await searchParams;
  const status = statusFromParam(sp.durum);
  const notice = Array.isArray(sp.bildirim) ? sp.bildirim[0] : sp.bildirim;

  let reviews: AdminReview[];
  try {
    reviews = await listReviewsForAdmin(await createClient(), status);
  } catch {
    return <PanelMessage kind="error">Yorumlar yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  return (
    <>
      <Tabs current={status} />
      {notice === "onaylandi" ? <PanelMessage kind="success">{moderationDoneMessage("approved")}</PanelMessage> : null}
      {notice === "reddedildi" ? <PanelMessage kind="success">{moderationDoneMessage("rejected")}</PanelMessage> : null}
      {notice === "hata" ? (
        <PanelMessage kind="error">İşlem yapılamadı. Sayfayı yenileyip tekrar deneyin.</PanelMessage>
      ) : null}
      <ReviewModerationList reviews={reviews} status={status} />
    </>
  );
}

export default function ReviewsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageHeading>Yorumlar</PageHeading>
        <p className={`max-w-2xl text-base ${muted}`}>
          Hizmeti biten hastaların yorumları. Onayladığınız yorum sitede ad ve soyadın baş harfiyle (ör. “Ayşe K.”)
          görünür; tam ad ve telefon hiçbir zaman gösterilmez.
        </p>
      </div>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

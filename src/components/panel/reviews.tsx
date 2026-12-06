import Link from "next/link";
import { moderateReviewAction } from "@/app/panel/(shell)/yorumlar/actions";
import { panelButtonClass, panelCardClass, panelSecondaryButtonClass } from "@/components/panel/ui";
import type { AdminReview } from "@/lib/reviews/data";
import {
  moderationActions,
  moderationButtonLabel,
  starsText,
  STATUS_LABELS,
  statusParam,
  type ReviewStatus,
} from "@/lib/reviews/moderation";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" });
const fmt = (iso: string | null) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : dateFormat.format(d);
};
const muted = "text-sm text-zinc-700 dark:text-zinc-300";
const link =
  "font-semibold text-blue-800 underline underline-offset-2 hover:text-blue-900 dark:text-gold-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700";

const EMPTY: Record<ReviewStatus, string> = {
  pending: "Onay bekleyen yorum yok.",
  approved: "Henüz onaylanmış yorum yok.",
  rejected: "Reddedilmiş yorum yok.",
};

export function ReviewModerationList({ reviews, status }: { reviews: AdminReview[]; status: ReviewStatus }) {
  if (reviews.length === 0) {
    return <p className={`${panelCardClass} text-base text-zinc-700 dark:text-zinc-300`}>{EMPTY[status]}</p>;
  }
  return (
    <ul className="flex flex-col gap-4">
      {reviews.map((r) => (
        <li key={r.id} className={`${panelCardClass} flex flex-col gap-4`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xl tracking-wide text-gold-600 dark:text-gold-400">
              <span aria-hidden>{starsText(r.rating)}</span>
              <span className="sr-only">5 üzerinden {r.rating} yıldız</span>
            </p>
            <p className={muted}>
              {STATUS_LABELS[r.status]} · Yazıldı: {fmt(r.createdAt)}
              {r.reviewedAt ? ` · İşlem: ${fmt(r.reviewedAt)}` : ""}
            </p>
          </div>
          <p className="whitespace-pre-line break-words text-base text-zinc-900 dark:text-zinc-100">{r.body}</p>
          <p className={muted}>
            Sitede görünecek ad: <strong className="font-semibold text-zinc-900 dark:text-white">{r.displayName ?? "A client"}</strong>
            {r.packageName ? ` · Paket: ${r.packageName}` : ""} ·{" "}
            <Link href={`/panel/hastalar/${r.contactId}`} className={link}>
              Hasta kartı
            </Link>
          </p>
          <div className="flex flex-wrap gap-3">
            {moderationActions(r.status).map((target) => (
              <form key={target} action={moderateReviewAction}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={target} />
                <input type="hidden" name="durum" value={statusParam(status)} />
                <button type="submit" className={target === "approved" ? panelButtonClass : panelSecondaryButtonClass}>
                  {moderationButtonLabel(target, r.status)}
                </button>
              </form>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

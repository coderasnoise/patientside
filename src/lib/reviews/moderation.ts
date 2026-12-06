// Panel side of reviews: the status filter in the address and the labels. Pure, so it is unit tested.

export type ReviewStatus = "pending" | "approved" | "rejected";
export const REVIEW_STATUSES: readonly ReviewStatus[] = ["pending", "approved", "rejected"];

export function isReviewStatus(v: unknown): v is ReviewStatus {
  return v === "pending" || v === "approved" || v === "rejected";
}

// ?durum=bekleyen|onaylanan|reddedilen in the panel address. Anything else shows the pending ones.
const SLUGS: Record<ReviewStatus, string> = { pending: "bekleyen", approved: "onaylanan", rejected: "reddedilen" };

export function statusFromParam(raw: string | string[] | undefined): ReviewStatus {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const hit = REVIEW_STATUSES.find((s) => SLUGS[s] === v);
  return hit ?? "pending";
}

export function statusParam(status: ReviewStatus): string {
  return SLUGS[status];
}

export const STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: "Bekleyen",
  approved: "Onaylanan",
  rejected: "Reddedilen",
};

// What an admin may do with a review in each status. A published review can be taken down (rejected);
// a rejected one can still be approved.
export function moderationActions(status: ReviewStatus): ReviewStatus[] {
  if (status === "pending") return ["approved", "rejected"];
  if (status === "approved") return ["rejected"];
  return ["approved"];
}

export function moderationButtonLabel(target: ReviewStatus, from: ReviewStatus): string {
  if (target === "approved") return "Onayla ve yayınla";
  return from === "approved" ? "Yayından kaldır" : "Reddet";
}

export function moderationDoneMessage(target: ReviewStatus): string {
  return target === "approved" ? "Yorum onaylandı, sitede görünüyor." : "Yorum reddedildi, sitede görünmüyor.";
}

export function starsText(rating: number): string {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  return "★".repeat(r) + "☆".repeat(5 - r);
}

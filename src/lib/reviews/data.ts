import { isReviewStatus, type ReviewStatus } from "./moderation";
import type { OwnReview } from "./eligibility";
import type { ReviewInput } from "./validation";

// Review reads and writes with the SIGNED-IN USER's Supabase client: RLS lets a patient insert a review for their
// own ended period and read their own reviews; only active admins read all reviews and change the status.

type Db = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export type AdminReview = {
  id: string;
  contactId: string;
  rating: number;
  body: string;
  displayName: string | null;
  status: ReviewStatus;
  createdAt: string;
  reviewedAt: string | null;
  packageName: string | null;
};

type PkgRel = { name: string | null } | Array<{ name: string | null }> | null;
type PeriodRel =
  | { packages: PkgRel }
  | Array<{ packages: PkgRel }>
  | null;
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

// The panel list is per status and newest first; this cap only protects the page if it ever grows a lot.
export const ADMIN_LIST_LIMIT = 200;

export async function listOwnReviews(db: Db, contactId: string): Promise<OwnReview[]> {
  const { data, error } = await db
    .from("reviews")
    .select("id, service_period_id, rating, body, status, created_at")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`reviews query failed: ${error.code ?? "unknown"}`);
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    servicePeriodId: String(r.service_period_id),
    rating: Number(r.rating),
    body: String(r.body ?? ""),
    status: String(r.status),
    createdAt: String(r.created_at),
  }));
}

export async function insertReview(
  db: Db,
  input: ReviewInput,
): Promise<{ ok: true } | { ok: false; code: string | undefined }> {
  // Only these three columns may be sent (column grant); the database fills in the contact, the short name and
  // the 'pending' status.
  const { error } = await db
    .from("reviews")
    .insert({ service_period_id: input.servicePeriodId, rating: input.rating, body: input.body });
  if (error) return { ok: false, code: error.code };
  return { ok: true };
}

export async function listReviewsForAdmin(db: Db, status: ReviewStatus): Promise<AdminReview[]> {
  const order = status === "pending" ? "created_at" : "reviewed_at";
  const { data, error } = await db
    .from("reviews")
    .select("id, contact_id, rating, body, display_name, status, created_at, reviewed_at, service_periods(packages(name))")
    .eq("status", status)
    .order(order, { ascending: false })
    .limit(ADMIN_LIST_LIMIT);
  if (error) throw new Error(`reviews list failed: ${error.code ?? "unknown"}`);
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    contactId: String(r.contact_id),
    rating: Number(r.rating),
    body: String(r.body ?? ""),
    displayName: (r.display_name as string | null) ?? null,
    status: isReviewStatus(r.status) ? r.status : "pending",
    createdAt: String(r.created_at),
    reviewedAt: (r.reviewed_at as string | null) ?? null,
    packageName: one(one(r.service_periods as PeriodRel)?.packages ?? null)?.name ?? null,
  }));
}

export async function countPendingReviews(db: Db): Promise<number> {
  const { count, error } = await db
    .from("reviews")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw new Error(`reviews count failed: ${error.code ?? "unknown"}`);
  return count ?? 0;
}

// RLS makes a change by a non-admin match 0 rows instead of failing, so check the result.
export async function setReviewStatus(
  db: Db,
  id: string,
  status: ReviewStatus,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await db.from("reviews").update({ status }).eq("id", id).select("id");
  if (error) return { ok: false, error: "İşlem yapılamadı. Biraz sonra tekrar deneyin." };
  if (!data || data.length === 0) return { ok: false, error: "Yorum bulunamadı veya bu işlem için yetkiniz yok." };
  return { ok: true };
}

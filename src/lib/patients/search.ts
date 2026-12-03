import { isContactStatus, type ContactStatus } from "./labels";

export const MAX_QUERY_LENGTH = 100;
export const PAGE_SIZE = 25;
export const MAX_PAGE = 10000;

// Trim, drop control characters, collapse whitespace, cap the length. The database treats the
// result as plain text (no LIKE wildcards), so nothing else needs escaping here.
export function normalizeSearchQuery(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
}

export function parsePageParam(raw: unknown): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !/^[0-9]{1,6}$/.test(value)) return 1;
  const n = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(n) || n < 1) return 1;
  return Math.min(n, MAX_PAGE);
}

export function parseStatusParam(raw: unknown): ContactStatus | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isContactStatus(value) ? value : null;
}

export type PatientListParams = { q: string; status: ContactStatus | null; page: number };

export function parseListParams(
  sp: Record<string, string | string[] | undefined>,
): PatientListParams {
  return {
    q: normalizeSearchQuery(sp.q),
    status: parseStatusParam(sp.durum),
    page: parsePageParam(sp.sayfa),
  };
}

// Builds a link that keeps the filters; defaults are left out so URLs stay short.
export function buildListHref(p: Partial<PatientListParams>): string {
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (p.status) qs.set("durum", p.status);
  if (p.page && p.page > 1) qs.set("sayfa", String(p.page));
  const s = qs.toString();
  return s ? `/panel/hastalar?${s}` : "/panel/hastalar";
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / PAGE_SIZE));
}

export const STATUS_FILTERS: ReadonlyArray<{ value: ContactStatus | null; label: string }> = [
  { value: null, label: "Hepsi" },
  { value: "patient", label: "Hasta" },
  { value: "lead", label: "Aday" },
  { value: "completed", label: "Tamamlanan" },
];

const DATE_FORMAT = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? "-" : DATE_FORMAT.format(d);
}

export function advisorChange(
  periodId: unknown,
  advisorId: unknown,
  activeStaffIds: ReadonlySet<string>,
): { ok: true; value: { periodId: string; advisorId: string } } | { ok: false; error: string } {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof periodId !== "string" || !UUID.test(periodId)) return { ok: false, error: "Hizmet dönemi bulunamadı." };
  if (typeof advisorId !== "string" || !UUID.test(advisorId) || !activeStaffIds.has(advisorId.toLowerCase())) {
    return { ok: false, error: "Geçerli bir danışman seçin." };
  }
  return { ok: true, value: { periodId, advisorId: advisorId.toLowerCase() } };
}

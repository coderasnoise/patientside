import { estimatePaymentTryMinor, type FxRateRow } from "@/lib/fx/rates";
import { isCurrencyCode, type CurrencyCode } from "@/lib/money";
import { addDays, daysBetween, istanbulDateOf, istanbulDayStartMs, parseIsoDate, toIstanbulIso } from "@/lib/time/istanbul";

// Pure parts of the payment list export (task 4.8): range validation, column layout and row building.

export const MAX_EXPORT_DAYS = 366;

export type ExportRange = {
  /** Istanbul calendar days, inclusive. */
  fromDate: string;
  toDate: string;
  /** Instants: from inclusive, to EXCLUSIVE (00:00 Istanbul of the day after toDate). */
  fromIso: string;
  toIso: string;
};

export function parseExportRange(
  from: unknown,
  to: unknown,
): { ok: true; range: ExportRange } | { ok: false; error: string } {
  if (!parseIsoDate(from) || !parseIsoDate(to)) {
    return { ok: false, error: "Başlangıç ve bitiş tarihi YYYY-AA-GG biçiminde geçerli bir tarih olmalı." };
  }
  const fromDate = from as string;
  const toDate = to as string;
  if (toDate < fromDate) return { ok: false, error: "Bitiş tarihi başlangıç tarihinden önce olamaz." };
  if (daysBetween(fromDate, toDate) + 1 > MAX_EXPORT_DAYS) {
    return { ok: false, error: `En fazla ${MAX_EXPORT_DAYS} günlük aralık dışa aktarılabilir.` };
  }
  return {
    ok: true,
    range: {
      fromDate,
      toDate,
      fromIso: new Date(istanbulDayStartMs(fromDate)).toISOString(),
      toIso: new Date(istanbulDayStartMs(addDays(toDate, 1))).toISOString(),
    },
  };
}

export function exportFileName(range: Pick<ExportRange, "fromDate" | "toDate">): string {
  return `odemeler_${range.fromDate}_${range.toDate}.csv`;
}

// 12050 -> '120.50' (major units, dot decimal, no thousands separator). Integer arithmetic only.
export function minorToMajorText(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export const STATUS_LABELS_TR: Record<string, string> = {
  pending: "Beklemede",
  succeeded: "Başarılı",
  failed: "Başarısız",
  abandoned: "Yarıda bırakıldı",
  disputed: "İtirazlı",
};

export const EXPORT_HEADERS = [
  "Ödeme no",
  "Tarih (İstanbul)",
  "iyzico ödeme no",
  "Hasta adı",
  "E-posta",
  "Telefon",
  "Paket",
  "Para birimi",
  "Tutar",
  "Durum",
  "İtirazlı",
  "Tahmini TL",
] as const;

export type PaymentExportRecord = {
  id: string;
  createdAt: string;
  paidAt: string | null;
  providerPaymentId: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  packageName: string | null;
  currency: string;
  amountMinor: number;
  status: string;
  disputed: boolean;
};

// Estimated TL only for money that actually arrived (succeeded or disputed) and only when a rate exists.
export function buildExportRow(p: PaymentExportRecord, rates: readonly FxRateRow[]): Array<string | number> {
  const when = p.paidAt ?? p.createdAt;
  const isDisputed = p.disputed || p.status === "disputed";
  let estimate = "";
  if ((p.status === "succeeded" || p.status === "disputed") && isCurrencyCode(p.currency)) {
    const minor = estimatePaymentTryMinor(rates, p.amountMinor, p.currency as CurrencyCode, istanbulDateOf(when));
    if (minor !== null) estimate = minorToMajorText(minor);
  }
  return [
    p.id,
    toIstanbulIso(when),
    p.providerPaymentId ?? "",
    p.fullName ?? "",
    p.email ?? "",
    p.phone ?? "",
    p.packageName ?? "",
    p.currency,
    minorToMajorText(p.amountMinor),
    STATUS_LABELS_TR[p.status] ?? p.status,
    isDisputed ? "evet" : "hayır",
    estimate,
  ];
}

export type ContactStatus = "lead" | "patient" | "completed";
export type PeriodStatus = "active" | "completed";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "abandoned" | "disputed";

const CONTACT_LABELS: Record<ContactStatus, string> = {
  lead: "Aday",
  patient: "Hasta",
  completed: "Tamamlanan",
};
const PERIOD_LABELS: Record<PeriodStatus, string> = { active: "Aktif", completed: "Tamamlandı" };
const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  succeeded: "Başarılı",
  failed: "Başarısız",
  pending: "Beklemede",
  abandoned: "Yarıda bırakıldı",
  disputed: "İtiraz",
};

export function isContactStatus(v: unknown): v is ContactStatus {
  return v === "lead" || v === "patient" || v === "completed";
}
export function isPeriodStatus(v: unknown): v is PeriodStatus {
  return v === "active" || v === "completed";
}
export function isPaymentStatus(v: unknown): v is PaymentStatus {
  return typeof v === "string" && v in PAYMENT_LABELS;
}

export function contactStatusLabel(v: string): string {
  return isContactStatus(v) ? CONTACT_LABELS[v] : "Bilinmiyor";
}
export function periodStatusLabel(v: string): string {
  return isPeriodStatus(v) ? PERIOD_LABELS[v] : "Bilinmiyor";
}
// The `disputed` flag on a payment also counts as an objection, whatever the status says.
export function paymentStatusLabel(v: string, disputedFlag = false): string {
  if (disputedFlag) return PAYMENT_LABELS.disputed;
  return isPaymentStatus(v) ? PAYMENT_LABELS[v] : "Bilinmiyor";
}

export type BadgeTone = "green" | "blue" | "amber" | "red" | "zinc";

export function contactStatusTone(v: string): BadgeTone {
  return v === "patient" ? "green" : v === "lead" ? "blue" : "zinc";
}
export function periodStatusTone(v: string): BadgeTone {
  return v === "active" ? "green" : "zinc";
}
export function paymentStatusTone(v: string, disputedFlag = false): BadgeTone {
  if (disputedFlag || v === "disputed") return "red";
  if (v === "succeeded") return "green";
  if (v === "failed") return "red";
  if (v === "pending") return "amber";
  return "zinc";
}

export function consentLabel(granted: boolean): string {
  return granted ? "İzin var" : "İzin yok";
}

// 24 hour first-message rule: after a payment the patient must get the first message within 24 hours
// (any day, any time). The timer starts at the payment's paid_at and stops when first_message_sent_at is set.

export const HOUR_MS = 60 * 60 * 1000;
export const WARNING_AFTER_MS = 20 * HOUR_MS;
export const DEADLINE_MS = 24 * HOUR_MS;

export type SlaState = "done" | "ok" | "warning" | "overdue";
export type SlaStatus = { state: SlaState; elapsedMs: number; remainingMs: number };

type TimeInput = Date | string | number;

function toMs(v: TimeInput): number {
  return v instanceof Date ? v.getTime() : typeof v === "number" ? v : new Date(v).getTime();
}

export function slaStatus(input: {
  paidAt: TimeInput;
  firstMessageAt?: TimeInput | null;
  now: TimeInput;
}): SlaStatus {
  const paid = toMs(input.paidAt);
  const now = toMs(input.now);
  const elapsedMs = Math.max(0, now - paid);
  const remainingMs = DEADLINE_MS - elapsedMs; // negative once overdue
  if (input.firstMessageAt !== null && input.firstMessageAt !== undefined && input.firstMessageAt !== "") {
    return { state: "done", elapsedMs, remainingMs };
  }
  const state: SlaState = elapsedMs >= DEADLINE_MS ? "overdue" : elapsedMs >= WARNING_AFTER_MS ? "warning" : "ok";
  return { state, elapsedMs, remainingMs };
}

export function slaBadgeLabel(state: SlaState): string {
  switch (state) {
    case "done":
      return "Gönderildi";
    case "ok":
      return "Zamanında";
    case "warning":
      return "4 saatten az kaldı";
    case "overdue":
      return "Süre doldu";
  }
}

export function slaBadgeTone(state: SlaState): "green" | "amber" | "red" | "zinc" {
  return state === "ok" ? "green" : state === "warning" ? "amber" : state === "overdue" ? "red" : "zinc";
}

// "3 sa 12 dk kaldı", "2 sa gecikti", "15 dk gecikti". Minutes are rounded down for time left (never promise
// more time than there is) and rounded down for lateness too.
export function slaTimeText(s: SlaStatus): string {
  if (s.state === "done") return "";
  const late = s.remainingMs <= 0;
  const totalMin = Math.floor(Math.abs(s.remainingMs) / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (late) {
    if (h === 0) return `${Math.max(m, 1)} dk gecikti`;
    return m === 0 ? `${h} sa gecikti` : `${h} sa ${m} dk gecikti`;
  }
  if (h === 0) return `${m} dk kaldı`;
  return m === 0 ? `${h} sa kaldı` : `${h} sa ${m} dk kaldı`;
}

// Sort key for lists: least time left first (overdue ones, most late first, come before everything else).
export function bySlaRemaining<T extends { paidAt: TimeInput }>(a: T, b: T): number {
  return toMs(a.paidAt) - toMs(b.paidAt);
}

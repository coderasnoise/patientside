import type { CurrencyCode } from "@/lib/money";
import { decimalToMinor } from "./iyzico/amount";
import type { RetrieveResult } from "./iyzico/response";

export type PaymentRow = { id: string; status: string; amountMinor: number; currency: CurrencyCode };

export type Decision =
  | { action: "none"; why: "not_pending" | "undecided" }
  | { action: "succeed"; providerPaymentId: string }
  | { action: "fail"; reason: string };

// Pure: given OUR row and iyzico's verified retrieve result (null = the retrieve call could not
// be completed), decide the next state. Only 'pending' rows ever change.
export function decidePayment(row: PaymentRow, result: RetrieveResult | null): Decision {
  if (row.status !== "pending") return { action: "none", why: "not_pending" };
  if (!result) return { action: "none", why: "undecided" };
  if (result.kind === "invalid") return { action: "none", why: "undecided" };
  if (result.status !== "success") return { action: "fail", reason: `iyzico_${result.errorCode ?? "failure"}` };

  // Money and references must match our row exactly.
  const paid = decimalToMinor(result.paidPrice);
  if (
    result.conversationId !== row.id ||
    result.basketId !== row.id ||
    paid !== row.amountMinor ||
    result.currency !== row.currency
  ) {
    return { action: "fail", reason: "amount_mismatch" };
  }
  if (result.fraudStatus === 0) return { action: "none", why: "undecided" }; // in fraud review; webhook (2.9) settles it
  if (result.fraudStatus === -1) return { action: "fail", reason: "fraud_rejected" };
  if (result.fraudStatus !== 1) return { action: "fail", reason: "fraud_status_unknown" };
  if (result.paymentStatus && result.paymentStatus.toUpperCase() !== "SUCCESS") {
    return { action: "fail", reason: "payment_status_not_success" };
  }
  if (!result.paymentId) return { action: "fail", reason: "missing_payment_id" };
  return { action: "succeed", providerPaymentId: result.paymentId };
}

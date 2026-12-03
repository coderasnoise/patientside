import { isCurrencyCode } from "@/lib/money";
import { decidePayment, type Decision } from "./decision";
import type { RetrieveResult } from "./iyzico/response";

// Minimal structural view of the admin client so tests can fake it.
type Res<T> = PromiseLike<{ data: T; error: unknown }>;
export type PaymentsDb = {
  from(table: "payments"): {
    select(cols: string): { eq(c: string, v: string): { maybeSingle(): Res<Record<string, unknown> | null> } };
    update(values: Record<string, unknown>): {
      eq(c: string, v: string): { eq(c: string, v: string): { select(cols: string): Res<unknown[] | null> } };
    };
  };
};

export type SettleOutcome = { paymentId: string | null; decision: Decision | { action: "unknown_token" } };

// Handles an iyzico callback. Identifies the payment ONLY by the token; the outcome comes from
// iyzico's retrieve endpoint (fetchResult), never from posted fields. The update is conditional
// on status='pending', so repeated callbacks are idempotent.
export async function settleByToken(
  db: PaymentsDb,
  token: string,
  fetchResult: (token: string, paymentId: string) => Promise<RetrieveResult | null>,
  nowIso: string = new Date().toISOString(),
): Promise<SettleOutcome> {
  const { data: row, error } = await db
    .from("payments")
    .select("id, status, amount_minor, currency")
    .eq("provider_token", token)
    .maybeSingle();
  if (error) throw new Error("payment lookup failed");
  if (!row) return { paymentId: null, decision: { action: "unknown_token" } };

  const id = String(row.id);
  if (!isCurrencyCode(row.currency) || typeof row.amount_minor !== "number") {
    return { paymentId: id, decision: { action: "none", why: "undecided" } };
  }
  const payment = { id, status: String(row.status), amountMinor: row.amount_minor, currency: row.currency };
  if (payment.status !== "pending") {
    return { paymentId: id, decision: { action: "none", why: "not_pending" } }; // no iyzico call needed
  }

  const decision = decidePayment(payment, await fetchResult(token, id));
  if (decision.action === "none") return { paymentId: id, decision };

  const values =
    decision.action === "succeed"
      ? { status: "succeeded", provider_payment_id: decision.providerPaymentId, paid_at: nowIso, failure_reason: null }
      : { status: "failed", failure_reason: decision.reason };
  const { error: updateError } = await db
    .from("payments")
    .update(values)
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (updateError) throw new Error("payment update failed");
  return { paymentId: id, decision };
}

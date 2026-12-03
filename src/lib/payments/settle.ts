import { isCurrencyCode } from "@/lib/money";
import { decidePayment, type Decision } from "./decision";
import type { RetrieveResult } from "./iyzico/response";

// Minimal structural view of the admin client so tests can fake it.
type Res<T> = PromiseLike<{ data: T; error: unknown }>;
export type PaymentsDb = {
  from(table: "payments"): {
    select(cols: string): { eq(c: string, v: string): { maybeSingle(): Res<Record<string, unknown> | null> } };
  };
  rpc(fn: "settle_payment_success" | "fail_payment", args: Record<string, unknown>): Res<unknown>;
};

export type PaymentLookup = { token: string } | { id: string };

export type SettleOutcome = {
  paymentId: string | null;
  decision: Decision | { action: "unknown_token" };
  /** false when iyzico's retrieve call could not be completed (a retry may help). */
  retrieved: boolean;
  /** `status` returned by the settlement RPC, when one was called. */
  rpcStatus?: string;
};

// Failure reasons that must never be overturned by a later "success" signal.
const FINAL_FAILURES = new Set(["amount_mismatch", "fraud_rejected"]);

// A payment we marked failed (e.g. iyzico hiccup) may still turn out paid, so it is re-verified
// like a pending one. The database function enforces the same rule.
function isOpen(status: string, reason: unknown): boolean {
  return status === "pending" || (status === "failed" && !(typeof reason === "string" && FINAL_FAILURES.has(reason)));
}

function rpcStatusOf(data: unknown): string | undefined {
  return typeof data === "object" && data !== null && typeof (data as { status?: unknown }).status === "string"
    ? (data as { status: string }).status
    : undefined;
}

// THE settlement path, shared by the browser callback and the webhook. Identifies the payment by
// token (callback) or id (webhook fallback); the outcome comes from iyzico's retrieve endpoint
// (fetchResult), never from posted fields. All state changes go through the atomic RPCs, so
// repeats and races are idempotent.
export async function settlePayment(
  db: PaymentsDb,
  lookup: PaymentLookup,
  fetchResult: (token: string, paymentId: string) => Promise<RetrieveResult | null>,
): Promise<SettleOutcome> {
  const key = "token" in lookup ? "provider_token" : "id";
  const value = "token" in lookup ? lookup.token : lookup.id;
  const { data: row, error } = await db
    .from("payments")
    .select("id, status, amount_minor, currency, failure_reason, provider_token")
    .eq(key, value)
    .maybeSingle();
  if (error) throw new Error("payment lookup failed");
  if (!row) return { paymentId: null, decision: { action: "unknown_token" }, retrieved: true };

  const id = String(row.id);
  const token = typeof row.provider_token === "string" && row.provider_token !== "" ? row.provider_token : null;
  if (!isCurrencyCode(row.currency) || typeof row.amount_minor !== "number" || !token) {
    return { paymentId: id, decision: { action: "none", why: "undecided" }, retrieved: true };
  }
  const status = String(row.status);
  if (!isOpen(status, row.failure_reason)) {
    return { paymentId: id, decision: { action: "none", why: "not_pending" }, retrieved: true }; // no iyzico call needed
  }

  const result = await fetchResult(token, id);
  // decidePayment only acts on 'pending'; a re-openable failed row is judged as if pending.
  const decision = decidePayment({ id, status: "pending", amountMinor: row.amount_minor, currency: row.currency }, result);
  if (decision.action === "none") return { paymentId: id, decision, retrieved: result !== null && result.kind !== "invalid" };

  const { data, error: rpcError } =
    decision.action === "succeed"
      ? await db.rpc("settle_payment_success", { p_payment_id: id, p_provider_payment_id: decision.providerPaymentId })
      : await db.rpc("fail_payment", { p_payment_id: id, p_reason: decision.reason });
  if (rpcError) throw new Error("payment settlement failed");
  return { paymentId: id, decision, retrieved: true, rpcStatus: rpcStatusOf(data) };
}

export function settleByToken(
  db: PaymentsDb,
  token: string,
  fetchResult: (token: string, paymentId: string) => Promise<RetrieveResult | null>,
): Promise<SettleOutcome> {
  return settlePayment(db, { token }, fetchResult);
}

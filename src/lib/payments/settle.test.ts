import { describe, expect, it, vi } from "vitest";
import { decidePayment } from "./decision";
import type { RetrieveResult } from "./iyzico/response";
import { settleByToken, settlePayment, type PaymentsDb } from "./settle";

const row = { id: "p1", status: "pending", amountMinor: 10000, currency: "GBP" as const };
const ok: RetrieveResult = {
  kind: "response", status: "success", conversationId: "p1", basketId: "p1", paidPrice: 100, currency: "GBP",
  paymentId: "987", paymentStatus: "SUCCESS", fraudStatus: 1,
};

describe("decidePayment", () => {
  it("succeeds on a matching verified result", () => {
    expect(decidePayment(row, ok)).toEqual({ action: "succeed", providerPaymentId: "987" });
  });
  it("is a no-op unless pending (idempotent)", () => {
    expect(decidePayment({ ...row, status: "succeeded" }, ok)).toEqual({ action: "none", why: "not_pending" });
    expect(decidePayment({ ...row, status: "failed" }, ok)).toEqual({ action: "none", why: "not_pending" });
  });
  it("fails with amount_mismatch on price, currency or reference differences", () => {
    for (const r of [{ paidPrice: 1 }, { currency: "EUR" }, { conversationId: "x" }, { basketId: "x" }]) {
      expect(decidePayment(row, { ...ok, ...r } as RetrieveResult)).toEqual({ action: "fail", reason: "amount_mismatch" });
    }
  });
  it("handles iyzico failure, fraud review and rejection", () => {
    expect(decidePayment(row, { kind: "response", status: "failure", errorCode: "5" })).toEqual({ action: "fail", reason: "iyzico_5" });
    expect(decidePayment(row, { ...ok, fraudStatus: 0 } as RetrieveResult)).toEqual({ action: "none", why: "undecided" });
    expect(decidePayment(row, { ...ok, fraudStatus: -1 } as RetrieveResult)).toEqual({ action: "fail", reason: "fraud_rejected" });
    expect(decidePayment(row, { ...ok, paymentStatus: "FAILURE" } as RetrieveResult)).toMatchObject({ action: "fail" });
  });
  it("stays pending when iyzico could not be reached", () => {
    expect(decidePayment(row, null)).toEqual({ action: "none", why: "undecided" });
    expect(decidePayment(row, { kind: "invalid" })).toEqual({ action: "none", why: "undecided" });
  });
});

type Rpc = { fn: string; args: Record<string, unknown> };
function fakeDb(dbRow: Record<string, unknown> | null, rpcData: unknown = { status: "settled" }) {
  const rpcs: Rpc[] = [];
  const lookups: [string, string][] = [];
  const db = {
    from: () => ({
      select: () => ({
        eq: (c: string, v: string) => {
          lookups.push([c, v]);
          return { maybeSingle: async () => ({ data: dbRow, error: null }) };
        },
      }),
    }),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcs.push({ fn, args });
      return { data: rpcData, error: null };
    },
  } as unknown as PaymentsDb;
  return { db, rpcs, lookups };
}
const dbRow = { id: "p1", status: "pending", amount_minor: 10000, currency: "GBP", failure_reason: null, provider_token: "tok" };

describe("settleByToken (RPC based)", () => {
  it("settles through settle_payment_success", async () => {
    const f = fakeDb(dbRow);
    const out = await settleByToken(f.db, "tok", async () => ok);
    expect(out).toMatchObject({ paymentId: "p1", retrieved: true, rpcStatus: "settled" });
    expect(f.rpcs).toEqual([{ fn: "settle_payment_success", args: { p_payment_id: "p1", p_provider_payment_id: "987" } }]);
    expect(f.lookups).toEqual([["provider_token", "tok"]]);
  });
  it("marks mismatch as failed via fail_payment", async () => {
    const f = fakeDb(dbRow, { status: "failed" });
    await settleByToken(f.db, "tok", async () => ({ ...ok, paidPrice: 5 }) as RetrieveResult);
    expect(f.rpcs).toEqual([{ fn: "fail_payment", args: { p_payment_id: "p1", p_reason: "amount_mismatch" } }]);
  });
  it("does not call iyzico or the database for an already settled payment", async () => {
    const f = fakeDb({ ...dbRow, status: "succeeded" });
    const fetchResult = vi.fn();
    const out = await settleByToken(f.db, "tok", fetchResult);
    expect(fetchResult).not.toHaveBeenCalled();
    expect(f.rpcs).toHaveLength(0);
    expect(out.decision).toEqual({ action: "none", why: "not_pending" });
  });
  it("never re-opens amount_mismatch / fraud_rejected failures", async () => {
    for (const failure_reason of ["amount_mismatch", "fraud_rejected"]) {
      const f = fakeDb({ ...dbRow, status: "failed", failure_reason });
      const fetchResult = vi.fn();
      await settleByToken(f.db, "tok", fetchResult);
      expect(fetchResult).not.toHaveBeenCalled();
      expect(f.rpcs).toHaveLength(0);
    }
  });
  it("re-verifies other failed payments and may settle a late success", async () => {
    const f = fakeDb({ ...dbRow, status: "failed", failure_reason: "iyzico_5" });
    await settleByToken(f.db, "tok", async () => ok);
    expect(f.rpcs.map((r) => r.fn)).toEqual(["settle_payment_success"]);
  });
  it("unknown token changes nothing", async () => {
    const f = fakeDb(null);
    const out = await settleByToken(f.db, "nope", vi.fn());
    expect(out.decision).toEqual({ action: "unknown_token" });
    expect(out.paymentId).toBeNull();
    expect(f.rpcs).toHaveLength(0);
  });
  it("leaves the row untouched when iyzico is unreachable and reports it", async () => {
    const f = fakeDb(dbRow);
    const out = await settleByToken(f.db, "tok", async () => null);
    expect(f.rpcs).toHaveLength(0);
    expect(out.retrieved).toBe(false);
  });
  it("looks up by id when asked", async () => {
    const f = fakeDb(dbRow);
    await settlePayment(f.db, { id: "p1" }, async () => ok);
    expect(f.lookups).toEqual([["id", "p1"]]);
  });
  it("throws when the RPC errors, so the caller can answer 5xx", async () => {
    const f = fakeDb(dbRow);
    (f.db as unknown as { rpc: unknown }).rpc = async () => ({ data: null, error: { code: "x" } });
    await expect(settleByToken(f.db, "tok", async () => ok)).rejects.toThrow();
  });
});

import { describe, expect, it, vi } from "vitest";
import { decidePayment } from "./decision";
import type { RetrieveResult } from "./iyzico/response";
import { settleByToken, type PaymentsDb } from "./settle";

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

function fakeDb(dbRow: Record<string, unknown> | null) {
  const updates: Record<string, unknown>[] = [];
  const conds: [string, string][] = [];
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: dbRow, error: null }) }) }),
      update: (v: Record<string, unknown>) => {
        updates.push(v);
        return { eq: (c: string, x: string) => { conds.push([c, x]); return { eq: (c2: string, x2: string) => { conds.push([c2, x2]); return { select: async () => ({ data: [], error: null }) }; } }; } };
      },
    }),
  } as unknown as PaymentsDb;
  return { db, updates, conds };
}
const dbRow = { id: "p1", status: "pending", amount_minor: 10000, currency: "GBP" };

describe("settleByToken", () => {
  it("marks succeeded with a conditional update", async () => {
    const f = fakeDb(dbRow);
    const out = await settleByToken(f.db, "tok", async () => ok, "2026-01-01T00:00:00Z");
    expect(out.paymentId).toBe("p1");
    expect(f.updates[0]).toMatchObject({ status: "succeeded", provider_payment_id: "987", paid_at: "2026-01-01T00:00:00Z" });
    expect(f.conds).toContainEqual(["status", "pending"]);
  });
  it("marks mismatch as failed", async () => {
    const f = fakeDb(dbRow);
    await settleByToken(f.db, "tok", async () => ({ ...ok, paidPrice: 5 }) as RetrieveResult);
    expect(f.updates[0]).toEqual({ status: "failed", failure_reason: "amount_mismatch" });
  });
  it("does not call iyzico or update for an already settled payment", async () => {
    const f = fakeDb({ ...dbRow, status: "succeeded" });
    const fetchResult = vi.fn();
    const out = await settleByToken(f.db, "tok", fetchResult);
    expect(fetchResult).not.toHaveBeenCalled();
    expect(f.updates).toHaveLength(0);
    expect(out.decision).toEqual({ action: "none", why: "not_pending" });
  });
  it("unknown token changes nothing", async () => {
    const f = fakeDb(null);
    const out = await settleByToken(f.db, "nope", vi.fn());
    expect(out).toEqual({ paymentId: null, decision: { action: "unknown_token" } });
    expect(f.updates).toHaveLength(0);
  });
  it("leaves the row pending when iyzico is unreachable", async () => {
    const f = fakeDb(dbRow);
    await settleByToken(f.db, "tok", async () => null);
    expect(f.updates).toHaveLength(0);
  });
});

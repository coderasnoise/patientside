import { describe, expect, it } from "vitest";
import { paymentTotals, type PaymentLike } from "./totals";

const p = (amountMinor: number, currency: PaymentLike["currency"], status: string, disputed = false): PaymentLike => ({
  amountMinor,
  currency,
  status,
  disputed,
});

describe("paymentTotals", () => {
  it("returns an empty object for no payments", () => {
    expect(paymentTotals([])).toEqual({});
  });
  it("sums succeeded payments per currency without mixing them", () => {
    const t = paymentTotals([p(1000, "GBP", "succeeded"), p(500, "GBP", "succeeded"), p(2000, "EUR", "succeeded")]);
    expect(t.GBP).toEqual({ confirmedMinor: 1500, disputedMinor: 0, confirmedCount: 2, disputedCount: 0 });
    expect(t.EUR?.confirmedMinor).toBe(2000);
    expect(t.TRY).toBeUndefined();
  });
  it("ignores pending, failed and abandoned payments", () => {
    expect(paymentTotals([p(1, "GBP", "pending"), p(1, "GBP", "failed"), p(1, "GBP", "abandoned")])).toEqual({});
    expect(paymentTotals([p(1, "GBP", "failed", true)])).toEqual({});
  });
  it("reports disputed payments separately and keeps them out of the confirmed sum", () => {
    const t = paymentTotals([p(1000, "GBP", "succeeded"), p(700, "GBP", "succeeded", true), p(300, "GBP", "disputed")]);
    expect(t.GBP).toEqual({ confirmedMinor: 1000, disputedMinor: 1000, confirmedCount: 1, disputedCount: 2 });
  });
  it("skips payments with an unknown currency", () => {
    expect(paymentTotals([p(1000, null, "succeeded")])).toEqual({});
  });
});

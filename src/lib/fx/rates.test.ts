import { describe, expect, it } from "vitest";
import { estimatePaymentTryMinor, estimateTryMinor, rateOnOrBefore, type FxRateRow } from "./rates";

const rates: FxRateRow[] = [
  { rateDate: "2026-03-09", currency: "GBP", tryPerUnit: 41 },
  { rateDate: "2026-03-06", currency: "GBP", tryPerUnit: 40 },
  { rateDate: "2026-03-06", currency: "EUR", tryPerUnit: 35.5 },
];

describe("estimateTryMinor", () => {
  it("multiplies and rounds half up", () => {
    expect(estimateTryMinor(1000, "GBP", 40)).toBe(40000);
    expect(estimateTryMinor(1, "GBP", 0.5)).toBe(1); // 0.5 -> 1
    expect(estimateTryMinor(1, "GBP", 0.499999)).toBe(0);
    expect(estimateTryMinor(12345, "EUR", 46.5011)).toBe(574_056);
  });
  it("is exact where floating point is not", () => {

    expect(estimateTryMinor(1, "EUR", 1.5)).toBe(2);
    expect(estimateTryMinor(3, "EUR", 0.166667)).toBe(1); // 0.500001 -> 1
  });
  it("returns TRY unchanged and never needs a rate", () => {
    expect(estimateTryMinor(5000, "TRY", null)).toBe(5000);
  });
  it("returns null without a usable rate", () => {
    expect(estimateTryMinor(100, "GBP", null)).toBeNull();
    expect(estimateTryMinor(100, "GBP", undefined)).toBeNull();
    expect(estimateTryMinor(100, "GBP", 0)).toBeNull();
    expect(estimateTryMinor(100, "GBP", -1)).toBeNull();
    expect(estimateTryMinor(100, "GBP", Number.NaN)).toBeNull();
    expect(estimateTryMinor(100, "GBP", Number.POSITIVE_INFINITY)).toBeNull();
  });
  it("rejects bad amounts", () => {
    expect(estimateTryMinor(-1, "GBP", 40)).toBeNull();
    expect(estimateTryMinor(1.5, "GBP", 40)).toBeNull();
  });
});

describe("rateOnOrBefore", () => {
  it("uses the same day when a rate exists", () => {
    expect(rateOnOrBefore(rates, "GBP", "2026-03-09")?.tryPerUnit).toBe(41);
  });
  it("falls back over a weekend to the previous business day", () => {
    expect(rateOnOrBefore(rates, "GBP", "2026-03-08")?.tryPerUnit).toBe(40); // Sunday
    expect(rateOnOrBefore(rates, "GBP", "2026-03-07")?.rateDate).toBe("2026-03-06"); // Saturday
  });
  it("is per currency and ignores later rates", () => {
    expect(rateOnOrBefore(rates, "EUR", "2026-03-20")?.tryPerUnit).toBe(35.5);
    expect(rateOnOrBefore(rates, "GBP", "2026-03-05")).toBeNull();
    expect(rateOnOrBefore(rates, "TRY", "2026-03-09")).toBeNull();
    expect(rateOnOrBefore([], "GBP", "2026-03-09")).toBeNull();
  });
});

describe("estimatePaymentTryMinor", () => {
  it("looks up the rate for the payment day", () => {
    expect(estimatePaymentTryMinor(rates, 1000, "GBP", "2026-03-07")).toBe(40000);
    expect(estimatePaymentTryMinor(rates, 1000, "GBP", "2026-03-10")).toBe(41000);
    expect(estimatePaymentTryMinor(rates, 1000, "GBP", "2026-03-01")).toBeNull();
    expect(estimatePaymentTryMinor([], 1000, "TRY", "2026-03-01")).toBe(1000);
  });
});

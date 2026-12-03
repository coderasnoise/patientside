import { describe, expect, it } from "vitest";
import { parseRateInput, recentRatesFromDate, validateFxInput } from "./validation";

const NOW = Date.parse("2026-03-15T12:00:00Z");

describe("parseRateInput", () => {
  it("accepts dot or comma decimals", () => {
    expect(parseRateInput("54,2210")).toBe(54.221);
    expect(parseRateInput("54.2210")).toBe(54.221);
    expect(parseRateInput(" 41 ")).toBe(41);
    expect(parseRateInput("0,000001")).toBe(0.000001);
  });
  it("rejects bad input", () => {
    for (const v of ["", "0", "0,0", "-1", "abc", "1e3", "1.234,5", "54,2210123", "10000", "99999", "NaN", "5 4", null, undefined, 4]) {
      expect(parseRateInput(v)).toBeNull();
    }
  });
});

describe("validateFxInput", () => {
  it("normalizes a valid entry", () => {
    expect(validateFxInput({ rateDate: "2026-03-13", currency: "GBP", rate: "54,2210" }, NOW)).toEqual({
      ok: true,
      value: { rateDate: "2026-03-13", currency: "GBP", rate: "54.221000" },
    });
  });
  it("accepts today (Istanbul) but not tomorrow", () => {
    expect(validateFxInput({ rateDate: "2026-03-15", currency: "EUR", rate: "46" }, NOW).ok).toBe(true);
    const r = validateFxInput({ rateDate: "2026-03-16", currency: "EUR", rate: "46" }, NOW);
    expect(r.ok).toBe(false);
  });
  it("reports every problem", () => {
    const r = validateFxInput({ rateDate: "2026-02-30", currency: "TRY", rate: "0" }, NOW);
    expect(r).toMatchObject({ ok: false, errors: { rateDate: expect.any(String), currency: expect.any(String), rate: expect.any(String) } });
  });
  it("rejects old dates and USD", () => {
    expect(validateFxInput({ rateDate: "2019-12-31", currency: "GBP", rate: "5" }, NOW).ok).toBe(false);
    expect(validateFxInput({ rateDate: "2026-03-01", currency: "USD", rate: "5" }, NOW).ok).toBe(false);
  });
});

describe("recentRatesFromDate", () => {
  it("covers 14 days including today", () => {
    expect(recentRatesFromDate(NOW)).toBe("2026-03-02");
  });
});

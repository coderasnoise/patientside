import { describe, expect, it } from "vitest";
import { formatMoney, isCurrencyCode } from "./money";

describe("formatMoney", () => {
  it("formats GBP with two decimals", () => {
    expect(formatMoney(12345, "GBP")).toBe("£123.45");
    expect(formatMoney(5000, "GBP")).toBe("£50.00");
  });
  it("formats EUR", () => {
    expect(formatMoney(9900, "EUR")).toContain("99.00");
    expect(formatMoney(9900, "EUR")).toContain("€");
  });
  it("formats TRY with two decimals", () => {
    const s = formatMoney(150050, "TRY");
    expect(s).toContain("1,500.50");
    expect(s).toMatch(/TRY|₺/);
  });
  it("respects the locale", () => {
    expect(formatMoney(123456, "EUR", "de-DE")).toContain("1.234,56");
  });
});

describe("isCurrencyCode", () => {
  it("accepts only supported codes", () => {
    expect(isCurrencyCode("GBP")).toBe(true);
    expect(isCurrencyCode("USD")).toBe(false);
    expect(isCurrencyCode(undefined)).toBe(false);
    expect(isCurrencyCode("gbp")).toBe(false);
  });
});

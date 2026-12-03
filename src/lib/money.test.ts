import { describe, expect, it } from "vitest";
import { MAX_MINOR, formatMoney, isCurrencyCode, minorToInput, parseMajorToMinor } from "./money";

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

describe("parseMajorToMinor / minorToInput", () => {
  it("parses Turkish and plain decimals into minor units", () => {
    expect(parseMajorToMinor("1.250,50")).toBe(125050);
    expect(parseMajorToMinor("1250.5")).toBe(125050);
    expect(parseMajorToMinor("1250")).toBe(125000);
    expect(parseMajorToMinor("1.250")).toBe(125000);
    expect(parseMajorToMinor(" 0,5 ")).toBe(50);
    expect(parseMajorToMinor("0")).toBe(0);
  });
  it("rejects invalid input and amounts beyond the int column", () => {
    for (const bad of ["", "abc", "-1", "1,234", "1.2.3", "1 000", String(MAX_MINOR)]) {
      expect(parseMajorToMinor(bad), bad).toBeNull();
    }
    expect(parseMajorToMinor(null)).toBeNull();
    expect(parseMajorToMinor(5)).toBeNull();
  });
  it("round-trips through the form representation", () => {
    for (const minor of [1, 99, 100, 125050, 2_000_000]) {
      expect(parseMajorToMinor(minorToInput(minor))).toBe(minor);
    }
  });
});

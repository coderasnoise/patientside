import { describe, expect, it } from "vitest";
import { countryFromHeaders, currencyForCountry, resolveCurrency } from "./suggest";

describe("currencyForCountry", () => {
  it.each([
    ["GB", "GBP"],
    ["TR", "TRY"],
    ["DE", "EUR"],
    ["fr", "EUR"],
    ["IE", "EUR"],
    ["US", "GBP"],
    ["SE", "GBP"],
    ["", "GBP"],
    [null, "GBP"],
    [undefined, "GBP"],
  ])("%s -> %s", (country, expected) => {
    expect(currencyForCountry(country)).toBe(expected);
  });
});

describe("countryFromHeaders", () => {
  const mk = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
  it("prefers x-vercel-ip-country, then cf-ipcountry", () => {
    expect(countryFromHeaders(mk({ "x-vercel-ip-country": "TR", "cf-ipcountry": "DE" }))).toBe("TR");
    expect(countryFromHeaders(mk({ "cf-ipcountry": "DE" }))).toBe("DE");
    expect(countryFromHeaders(mk({}))).toBeNull();
  });
});

describe("resolveCurrency", () => {
  it("explicit param wins", () => {
    expect(resolveCurrency("EUR", "TR")).toEqual({ currency: "EUR", suggested: false });
  });
  it("invalid param falls back to suggestion", () => {
    expect(resolveCurrency("USD", "TR")).toEqual({ currency: "TRY", suggested: true });
    expect(resolveCurrency(undefined, null)).toEqual({ currency: "GBP", suggested: true });
  });
  it("uses first value of repeated param", () => {
    expect(resolveCurrency(["TRY", "EUR"], "GB").currency).toBe("TRY");
  });
});

import { describe, expect, it } from "vitest";
import { isUuid, mapPackageRow, mapPackageRows, pickPrice, type PackageRow } from "./mapping";

const row = (over: Partial<PackageRow> = {}): PackageRow => ({
  id: "20000000-0000-0000-0000-000000000001",
  name: "Fake",
  description: "d",
  duration_days: 14,
  package_prices: [
    { currency: "GBP", amount_minor: 1000 },
    { currency: "TRY", amount_minor: 50000 },
  ],
  ...over,
});

describe("mapPackageRow", () => {
  it("maps columns and price map in minor units", () => {
    expect(mapPackageRow(row())).toEqual({
      id: "20000000-0000-0000-0000-000000000001",
      name: "Fake",
      description: "d",
      durationDays: 14,
      prices: { GBP: 1000, TRY: 50000 },
    });
  });
  it("keeps a package without a price for some currency", () => {
    expect(mapPackageRow(row()).prices.EUR).toBeUndefined();
    expect(mapPackageRow(row({ package_prices: [] })).prices).toEqual({});
    expect(mapPackageRow(row({ package_prices: null })).prices).toEqual({});
  });
  it("drops unknown currencies and invalid amounts", () => {
    const m = mapPackageRow(
      row({
        package_prices: [
          { currency: "USD", amount_minor: 100 },
          { currency: "EUR", amount_minor: 0 },
          { currency: "GBP", amount_minor: 12.5 },
          { currency: "TRY", amount_minor: 200 },
        ],
      }),
    );
    expect(m.prices).toEqual({ TRY: 200 });
  });
  it("handles null/undefined rows list", () => {
    expect(mapPackageRows(null)).toEqual([]);
    expect(mapPackageRows([row(), row({ id: "x" })])).toHaveLength(2);
  });
});

describe("pickPrice", () => {
  it("returns the DB amount for a priced currency", () => {
    const p = pickPrice(mapPackageRow(row()), "GBP");
    expect(p).toMatchObject({ amountMinor: 1000, currency: "GBP", durationDays: 14 });
  });
  it("returns null for missing price or package", () => {
    expect(pickPrice(mapPackageRow(row()), "EUR")).toBeNull();
    expect(pickPrice(undefined, "GBP")).toBeNull();
  });
});

describe("isUuid", () => {
  it("validates uuids", () => {
    expect(isUuid("20000000-0000-0000-0000-000000000001")).toBe(true);
    expect(isUuid("nope")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

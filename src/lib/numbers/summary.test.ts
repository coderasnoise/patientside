import { describe, expect, it } from "vitest";
import { conversionRate, formatPercent, netTryMinor, parseMonthNumbers } from "./summary";

const base = {
  revenue_by_currency: [
    { currency: "GBP", count: 3, amount_minor: 3100, estimated_try_minor: 126100, missing_rate_count: 0 },
    { currency: "EUR", count: 1, amount_minor: 1000, estimated_try_minor: null, missing_rate_count: 1 },
  ],
  missing_rate_currencies: ["EUR"],
  revenue_try_minor: null,
  disputed_count: 2,
  disputed_by_currency: [{ currency: "GBP", count: 2, amount_minor: 4500 }],
  lawyer_cost_try_minor: 175050,
  packages: [{ package_id: "p1", name: "Paket A", count: 4, estimated_try_minor: null, missing_rate_count: 1 }],
  new_patients: 3,
  leads_created: 6,
  first_message_waiting: 2,
  first_message_overdue: 1,
  abandoned_payments: 5,
};

describe("conversionRate / net / percent", () => {
  it("divides new patients by leads and gives null for zero leads", () => {
    expect(conversionRate(3, 6)).toBe(0.5);
    expect(conversionRate(3, 0)).toBeNull();
    expect(conversionRate(0, 4)).toBe(0);
    expect(conversionRate(Number.NaN, 4)).toBeNull();
  });
  it("net is null when revenue is unknown", () => {
    expect(netTryMinor(null, 100)).toBeNull();
    expect(netTryMinor(1000, 250)).toBe(750);
    expect(netTryMinor(100, 250)).toBe(-150);
  });
  it("formats percent in Turkish style, dash for null", () => {
    expect(formatPercent(0.5)).toBe("%50");
    expect(formatPercent(0.3333)).toBe("%33,3");
    expect(formatPercent(null)).toBe("—");
  });
});

describe("parseMonthNumbers", () => {
  it("maps the database json", () => {
    const n = parseMonthNumbers(base)!;
    expect(n.revenueTryMinor).toBeNull();
    expect(n.netTryMinor).toBeNull();
    expect(n.missingRateCurrencies).toEqual(["EUR"]);
    expect(n.revenueByCurrency[1]).toMatchObject({ currency: "EUR", estimatedTryMinor: null, missingRateCount: 1 });
    expect(n.conversionRate).toBe(0.5);
    expect(n.packages[0]).toMatchObject({ packageId: "p1", name: "Paket A" });
  });
  it("computes net when revenue is known", () => {
    const n = parseMonthNumbers({ ...base, missing_rate_currencies: [], revenue_try_minor: 500000 })!;
    expect(n.netTryMinor).toBe(500000 - 175050);
  });
  it("returns null for null (non-admin), garbage or missing fields", () => {
    expect(parseMonthNumbers(null)).toBeNull();
    expect(parseMonthNumbers("x")).toBeNull();
    expect(parseMonthNumbers([])).toBeNull();
    expect(parseMonthNumbers({ ...base, new_patients: "3" })).toBeNull();
    expect(parseMonthNumbers({ ...base, revenue_by_currency: [{ currency: "USD" }] })).toBeNull();
    const { packages: _packages, ...rest } = base;
    void _packages;
    expect(parseMonthNumbers(rest)).toBeNull();
  });
});

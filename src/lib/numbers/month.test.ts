import { describe, expect, it } from "vitest";
import { currentMonthIstanbul, monthOptions, monthRange, parseMonthParam, previousMonthDates } from "./month";

const NOW = Date.parse("2026-03-15T12:00:00Z");

describe("month helpers", () => {
  it("current month uses Istanbul time", () => {
    expect(currentMonthIstanbul(Date.parse("2026-03-31T21:30:00Z"))).toBe("2026-04"); // already 1 April in Istanbul
    expect(currentMonthIstanbul(Date.parse("2026-03-31T20:30:00Z"))).toBe("2026-03");
  });
  it("accepts valid past and current months", () => {
    expect(parseMonthParam("2026-01", NOW)).toBe("2026-01");
    expect(parseMonthParam("2026-03", NOW)).toBe("2026-03");
  });
  it("falls back to the current month for bad or future input", () => {
    for (const v of [undefined, null, "", "2026-13", "2026-00", "26-03", "2026-3", "2026-03-01", ["2026-01"], "2026-04", "2019-12", "abcd-ef"]) {
      expect(parseMonthParam(v, NOW)).toBe("2026-03");
    }
  });
  it("computes the Istanbul range [from, to)", () => {
    const r = monthRange("2026-03");
    expect(r.from).toBe("2026-02-28T21:00:00.000Z");
    expect(r.to).toBe("2026-03-31T21:00:00.000Z");
    expect(r.label).toBe("Mart 2026");
    expect(r.previous).toBe("2026-02");
    expect(r.next).toBe("2026-04");
  });
  it("handles the year boundary and February", () => {
    expect(monthRange("2026-12")).toMatchObject({ to: "2026-12-31T21:00:00.000Z", next: "2027-01", label: "Aralık 2026" });
    expect(monthRange("2026-01")).toMatchObject({ previous: "2025-12" });
    expect(monthRange("2028-02").to).toBe("2028-02-29T21:00:00.000Z"); // leap year: ends after 29 Feb
  });
  it("throws for an invalid month", () => {
    expect(() => monthRange("2026-14")).toThrow();
  });
  it("lists selector options newest first", () => {
    const o = monthOptions(NOW, 4);
    expect(o.map((x) => x.value)).toEqual(["2026-03", "2026-02", "2026-01", "2025-12"]);
    expect(o[0].label).toBe("Mart 2026");
  });
  it("gives the previous month as day range", () => {
    expect(previousMonthDates(NOW)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousMonthDates(Date.parse("2026-01-10T00:00:00Z"))).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });
});

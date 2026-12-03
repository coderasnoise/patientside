import { describe, expect, it } from "vitest";
import { addDays, daysBetween, istanbulDateOf, istanbulDayStartMs, parseIsoDate, toIstanbulIso } from "./istanbul";

describe("istanbul time helpers", () => {
  it("maps instants to the Istanbul calendar day", () => {
    expect(istanbulDateOf("2026-03-09T21:30:00Z")).toBe("2026-03-10");
    expect(istanbulDateOf("2026-03-09T20:59:59Z")).toBe("2026-03-09");
    expect(istanbulDateOf(new Date("2026-12-31T21:00:00Z"))).toBe("2027-01-01");
  });
  it("finds the start of an Istanbul day", () => {
    expect(new Date(istanbulDayStartMs("2026-03-01")).toISOString()).toBe("2026-02-28T21:00:00.000Z");
  });
  it("validates calendar dates", () => {
    expect(parseIsoDate("2026-02-29")).toBeNull();
    expect(parseIsoDate("2028-02-29")).toEqual({ y: 2028, m: 2, d: 29 });
    expect(parseIsoDate("2026-13-01")).toBeNull();
    expect(parseIsoDate("2026-1-01")).toBeNull();
    expect(parseIsoDate(" 2026-01-01")).toBeNull();
    expect(parseIsoDate(null)).toBeNull();
  });
  it("adds days and counts between", () => {
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-01-01", "2026-12-31")).toBe(364);
  });
  it("formats ISO with +03:00", () => {
    expect(toIstanbulIso("2026-03-05T11:30:00Z")).toBe("2026-03-05T14:30:00+03:00");
    expect(toIstanbulIso("2026-03-05T22:30:00.123Z")).toBe("2026-03-06T01:30:00+03:00");
  });
  it("throws on garbage", () => {
    expect(() => istanbulDateOf("nope")).toThrow();
    expect(() => istanbulDayStartMs("2026-02-30")).toThrow();
  });
});

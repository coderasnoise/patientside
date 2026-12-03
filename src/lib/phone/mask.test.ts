import { describe, expect, it } from "vitest";
import { maskPhone } from "./mask";

describe("maskPhone", () => {
  it("keeps only the plus sign and the last 3 digits", () => {
    expect(maskPhone("+447700900123")).toBe(`+${"\u2022".repeat(9)}123`);
  });
  it("does not leak the country code or middle digits", () => {
    const m = maskPhone("+905551234567");
    expect(m.endsWith("567")).toBe(true);
    expect(m).not.toContain("90");
    expect(m).not.toContain("1234");
    expect(m.length).toBe("+905551234567".length);
  });
  it("returns very short input unchanged", () => {
    expect(maskPhone("+12")).toBe("+12");
  });
});

import { describe, expect, it } from "vitest";
import { formatWait, parseCodeInput, rateLimitMessage, verifyMessage } from "./messages";

describe("verifyMessage", () => {
  it("maps statuses to friendly text", () => {
    expect(verifyMessage({ status: "wrong", remaining_attempts: 3 })).toBe("That code is not correct. 3 attempts left.");
    expect(verifyMessage({ status: "wrong", remaining_attempts: 1 })).toBe("That code is not correct. 1 attempt left.");
    expect(verifyMessage({ status: "wrong", remaining_attempts: 0 })).toBe("Too many attempts. Request a new code.");
    expect(verifyMessage({ status: "locked" })).toBe("Too many attempts. Request a new code.");
    expect(verifyMessage({ status: "expired" })).toMatch(/expired/);
    expect(verifyMessage({ status: "no_code" })).toMatch(/no active code/);
  });
  it("does not reveal whose number it is", () => {
    const m = verifyMessage({ status: "phone_in_use" });
    expect(m).toBe("This number can't be used. Please contact support.");
    expect(m).not.toMatch(/another|account|user|already/i);
  });
});

describe("wait formatting", () => {
  it("uses seconds below 2 minutes and minutes above", () => {
    expect(formatWait(45)).toBe("45 seconds");
    expect(formatWait(1200)).toBe("20 minutes");
    expect(rateLimitMessage(30)).toContain("30 seconds");
  });
});

describe("parseCodeInput", () => {
  it("accepts exactly 6 digits, tolerating spaces", () => {
    expect(parseCodeInput("004211")).toBe("004211");
    expect(parseCodeInput(" 123 456 ")).toBe("123456");
  });
  it("rejects anything else", () => {
    for (const v of ["12345", "1234567", "12345a", "", null, undefined, 123456]) {
      expect(parseCodeInput(v)).toBeNull();
    }
  });
});

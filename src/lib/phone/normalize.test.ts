import { describe, expect, it } from "vitest";
import { normalizePhone, PHONE_NEEDS_COUNTRY_CODE, PHONE_REQUIRED } from "./normalize";

describe("normalizePhone", () => {
  it.each([
    ["+44 7400 123456", "+447400123456"],
    ["+44-7400-123456", "+447400123456"],
    ["+90 532 123 45 67", "+905321234567"],
    ["+1 (415) 555-2671", "+14155552671"],
    ["  +14155552671  ", "+14155552671"],
  ])("accepts %s", (input, e164) => {
    expect(normalizePhone(input)).toEqual({ ok: true, e164 });
  });

  it("rejects a missing country code", () => {
    expect(normalizePhone("07400 123456")).toEqual({ ok: false, error: PHONE_NEEDS_COUNTRY_CODE });
    expect(normalizePhone("5321234567")).toMatchObject({ ok: false });
  });

  it("uses an example number in the hint that is itself accepted", () => {
    const example = PHONE_NEEDS_COUNTRY_CODE.match(/\+[\d ]+\d/)?.[0];
    expect(example).toBeDefined();
    expect(normalizePhone(example!).ok).toBe(true);
  });

  it("rejects empty input", () => {
    expect(normalizePhone("  ")).toEqual({ ok: false, error: PHONE_REQUIRED });
  });

  it.each(["+", "+abc", "+44 77", "+44 7400 123456 ext 5", "hello", "+0 123456789", "+999999999999999999"])(
    "rejects garbage %s",
    (input) => {
      expect(normalizePhone(input).ok).toBe(false);
    },
  );
});

import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, normalizeWhatsAppNumber, paidMessageText } from "./link";

describe("normalizeWhatsAppNumber", () => {
  it("accepts digits-only E.164 without plus (and trims)", () => {
    expect(normalizeWhatsAppNumber("447700900123")).toBe("447700900123");
    expect(normalizeWhatsAppNumber(" 905551234567 ")).toBe("905551234567");
  });
  it.each([undefined, null, "", "   ", "+447700900123", "0044 7700 900123", "44-7700-900123", "07700900123", "abc", "1234567", "1234567890123456", "4477009001x3"])(
    "rejects %j",
    (v) => expect(normalizeWhatsAppNumber(v as string | null | undefined)).toBeNull(),
  );
});

describe("buildWhatsAppLink", () => {
  it("builds a wa.me link with an encoded text", () => {
    expect(buildWhatsAppLink("447700900123", "Hello, I just paid for A & B?")).toBe(
      "https://wa.me/447700900123?text=Hello%2C%20I%20just%20paid%20for%20A%20%26%20B%3F",
    );
  });
  it("encodes non-ASCII and newlines", () => {
    const link = buildWhatsAppLink("447700900123", "Merhaba\nş")!;
    expect(link).toContain("Merhaba%0A%C5%9F");
    expect(new URL(link).searchParams.get("text")).toBe("Merhaba\nş");
  });
  it("omits the query when there is no text", () => {
    expect(buildWhatsAppLink("447700900123")).toBe("https://wa.me/447700900123");
    expect(buildWhatsAppLink("447700900123", "  ")).toBe("https://wa.me/447700900123");
  });
  it("returns null for a missing or bad number, never a broken link", () => {
    expect(buildWhatsAppLink(undefined, "x")).toBeNull();
    expect(buildWhatsAppLink("+447700900123", "x")).toBeNull();
    expect(buildWhatsAppLink("", "x")).toBeNull();
  });
});

describe("paidMessageText", () => {
  it("uses the package name only", () => {
    expect(paidMessageText("Starter  Plan")).toBe("Hello, I just paid for Starter Plan.");
  });
  it("falls back without a name and caps the length", () => {
    expect(paidMessageText(null)).toBe("Hello, I just completed my payment.");
    expect(paidMessageText("x".repeat(500)).length).toBeLessThan(120);
  });
});

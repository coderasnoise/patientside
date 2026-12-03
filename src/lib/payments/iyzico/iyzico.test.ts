import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { decimalToMinor, minorToDecimalString } from "./amount";
import { buildInitializeBody, buildRetrieveBody, pickClientIp, splitName } from "./request";
import { isTrustedPaymentPageUrl, parseInitializeResponse, parseRetrieveResponse } from "./response";
import { buildAuthorization, hmacSha256Hex } from "./sign";

vi.mock("server-only", () => ({}));

describe("signing", () => {
  it("HMAC-SHA256 primitive matches RFC 4231 test case 2", () => {
    expect(hmacSha256Hex("Jefe", "what do ya want for nothing?")).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
  });
  // The docs' vectors do not publish the secret key, so this is a self-consistency test against
  // the documented algorithm (randomKey + uri path + body), not an official known-answer test.
  it("builds IYZWSv2 header per the documented algorithm", () => {
    const body = '{"binNumber":"589004"}';
    const header = buildAuthorization({ apiKey: "api", secretKey: "secret", randomKey: "123456789", uriPath: "/payment/bin/check", body });
    expect(header.startsWith("IYZWSv2 ")).toBe(true);
    const decoded = Buffer.from(header.slice(8), "base64").toString("utf8");
    const sig = createHmac("sha256", "secret").update(`123456789/payment/bin/check${body}`).digest("hex");
    expect(decoded).toBe(`apiKey:api&randomKey:123456789&signature:${sig}`);
  });
});

describe("amounts", () => {
  it("formats minor units for TRY/GBP/EUR", () => {
    expect(minorToDecimalString(12050, "TRY")).toBe("120.50");
    expect(minorToDecimalString(5, "GBP")).toBe("0.05");
    expect(minorToDecimalString(100000, "EUR")).toBe("1000.00");
    expect(minorToDecimalString(10, "GBP")).toBe("0.10");
  });
  it("rejects invalid amounts", () => {
    expect(() => minorToDecimalString(0, "TRY")).toThrow();
    expect(() => minorToDecimalString(1.5, "TRY")).toThrow();
    expect(() => minorToDecimalString(100, "USD" as never)).toThrow();
  });
  it("parses iyzico decimals with rounding", () => {
    expect(decimalToMinor(120.5)).toBe(12050);
    expect(decimalToMinor("120.0")).toBe(12000);
    expect(decimalToMinor(0.1 + 0.2)).toBe(30);
    expect(decimalToMinor("abc")).toBeNull();
    expect(decimalToMinor(null)).toBeNull();
  });
});

describe("request building", () => {
  const input = {
    paymentId: "pay-1", userId: "u1", packageId: "pk1", packageName: "Pkg", amountMinor: 12050, currency: "GBP" as const,
    callbackUrl: "https://site.test/api/payments/iyzico/callback", email: "a@b.test", fullName: "Ada Mary Lovelace",
    phoneE164: "+447700900001", ip: "1.2.3.4",
  };
  it("sets ids, prices, virtual item and buyer", () => {
    const b = buildInitializeBody(input);
    expect(b).toMatchObject({ conversationId: "pay-1", basketId: "pay-1", price: "120.50", paidPrice: "120.50", currency: "GBP", callbackUrl: input.callbackUrl });
    expect(b.basketItems).toHaveLength(1);
    expect(b.basketItems[0]).toMatchObject({ itemType: "VIRTUAL", price: "120.50", id: "pk1" });
    expect(b.buyer).toMatchObject({ id: "u1", name: "Ada Mary", surname: "Lovelace", email: "a@b.test", gsmNumber: "+447700900001", ip: "1.2.3.4" });
    expect(b.buyer.identityNumber).toBeTruthy();
  });
  it("helpers", () => {
    expect(splitName(null)).toEqual({ name: "Patient", surname: "Patient" });
    expect(splitName("Ada")).toEqual({ name: "Ada", surname: "Patient" });
    expect(pickClientIp("9.9.9.9, 10.0.0.1")).toBe("9.9.9.9");
    expect(pickClientIp("<script>")).toBe("127.0.0.1");
    expect(buildRetrieveBody("t", "c")).toEqual({ locale: "en", conversationId: "c", token: "t" });
  });
});

describe("response parsing", () => {
  it("initialize success and failure", () => {
    expect(parseInitializeResponse({ status: "success", token: "tok", paymentPageUrl: "https://sandbox-cfpayment.iyzipay.com/x" })).toEqual({
      ok: true, token: "tok", paymentPageUrl: "https://sandbox-cfpayment.iyzipay.com/x",
    });
    expect(parseInitializeResponse({ status: "failure", errorCode: "1000" })).toEqual({ ok: false, reason: "iyzico_1000" });
    expect(parseInitializeResponse({ status: "success" })).toEqual({ ok: false, reason: "missing_token" });
    expect(parseInitializeResponse("x")).toEqual({ ok: false, reason: "invalid_response" });
  });
  it("drops untrusted payment page urls", () => {
    expect(isTrustedPaymentPageUrl("https://evil.example/pay")).toBe(false);
    expect(isTrustedPaymentPageUrl("http://x.iyzipay.com/")).toBe(false);
    expect(parseInitializeResponse({ status: "success", token: "t", paymentPageUrl: "https://evil.example" })).toMatchObject({ ok: true, paymentPageUrl: undefined });
  });
  it("retrieve", () => {
    expect(parseRetrieveResponse({ status: "success", paymentId: 15285123, fraudStatus: 1, paidPrice: 10, currency: "TRY" })).toMatchObject({
      kind: "response", paymentId: "15285123", fraudStatus: 1,
    });
    expect(parseRetrieveResponse(null)).toEqual({ kind: "invalid" });
  });
});

describe("iyzicoPost", () => {
  it("sends signed request with mocked fetch", async () => {
    const { iyzicoPost, IyzicoTransportError } = await import("./client");
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ status: "success" }), { status: 200 }));
    const env = { apiKey: "k", secretKey: "s", baseUrl: "https://sandbox-api.iyzipay.com" };
    await iyzicoPost("/p", { a: 1 }, { env, fetchImpl: fetchImpl as never, randomKey: "r1" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://sandbox-api.iyzipay.com/p");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      buildAuthorization({ apiKey: "k", secretKey: "s", randomKey: "r1", uriPath: "/p", body: '{"a":1}' }),
    );
    const boom = vi.fn(async () => new Response("x", { status: 502 }));
    await expect(iyzicoPost("/p", {}, { env, fetchImpl: boom as never })).rejects.toBeInstanceOf(IyzicoTransportError);
  });
});

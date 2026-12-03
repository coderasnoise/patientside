import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { computeWebhookSignature, parseWebhookPayload, verifyWebhookSignature } from "./webhook";

const body = {
  paymentConversationId: "conv-1",
  merchantId: "m1",
  token: "tok-1",
  status: "SUCCESS",
  iyziReferenceCode: "ref",
  iyziEventType: "CHECKOUT_FORM_AUTH",
  iyziEventTime: 1700000000000,
  iyziPaymentId: 12345,
};

describe("webhook signature", () => {
  const p = parseWebhookPayload(body)!;
  // The docs publish no example secret/signature, so this is self-consistent with the documented
  // HPP algorithm: HMAC-SHA256(secret, secret+eventType+paymentId+token+conversationId+status).
  const expected = createHmac("sha256", "sek").update("sek" + "CHECKOUT_FORM_AUTH" + "12345" + "tok-1" + "conv-1" + "SUCCESS").digest("hex");
  it("matches the documented concatenation order", () => {
    expect(computeWebhookSignature("sek", p)).toBe(expected);
  });
  it("accepts the right header (case-insensitive hex) and rejects everything else", () => {
    expect(verifyWebhookSignature("sek", p, expected)).toBe(true);
    expect(verifyWebhookSignature("sek", p, expected.toUpperCase())).toBe(true);
    expect(verifyWebhookSignature("sek", p, null)).toBe(false);
    expect(verifyWebhookSignature("sek", p, "")).toBe(false);
    expect(verifyWebhookSignature("sek", p, expected.slice(1))).toBe(false);
    expect(verifyWebhookSignature("other", p, expected)).toBe(false);
    expect(verifyWebhookSignature("sek", { ...p, status: "FAILURE" }, expected)).toBe(false);
    expect(verifyWebhookSignature("sek", { ...p, token: "tok-2" }, expected)).toBe(false);
  });
});

describe("parseWebhookPayload", () => {
  it("parses a Checkout Form payload, stringifying the numeric payment id", () => {
    expect(parseWebhookPayload(body)).toMatchObject({ iyziPaymentId: "12345", token: "tok-1", paymentConversationId: "conv-1" });
  });
  it("rejects non-objects and missing signed fields", () => {
    expect(parseWebhookPayload(null)).toBeNull();
    expect(parseWebhookPayload([])).toBeNull();
    for (const k of ["paymentConversationId", "token", "status", "iyziEventType", "iyziPaymentId"]) {
      expect(parseWebhookPayload({ ...body, [k]: undefined })).toBeNull();
    }
    expect(parseWebhookPayload({ ...body, token: { a: 1 } })).toBeNull();
  });
});

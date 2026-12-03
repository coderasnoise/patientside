import { createHmac, timingSafeEqual } from "node:crypto";

// iyzico webhook (docs: https://docs.iyzico.com/en/advanced/webhook.md), HPP / Checkout Form format.
export const WEBHOOK_SIGNATURE_HEADER = "x-iyz-signature-v3";

export type WebhookPayload = {
  paymentConversationId: string;
  merchantId?: string;
  token: string;
  status: string;
  iyziReferenceCode?: string;
  iyziEventType: string;
  iyziEventTime?: number;
  iyziPaymentId: string;
};

const scalar = (v: unknown): string | undefined =>
  typeof v === "string" && v !== "" ? v : typeof v === "number" && Number.isSafeInteger(v) ? String(v) : undefined;

// Returns null if any field that takes part in the signature is missing or not a scalar.
export function parseWebhookPayload(json: unknown): WebhookPayload | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const j = json as Record<string, unknown>;
  const paymentConversationId = scalar(j.paymentConversationId);
  const token = scalar(j.token);
  const status = scalar(j.status);
  const iyziEventType = scalar(j.iyziEventType);
  const iyziPaymentId = scalar(j.iyziPaymentId);
  if (!paymentConversationId || !token || !status || !iyziEventType || !iyziPaymentId) return null;
  return {
    paymentConversationId,
    token,
    status,
    iyziEventType,
    iyziPaymentId,
    merchantId: scalar(j.merchantId),
    iyziReferenceCode: scalar(j.iyziReferenceCode),
    iyziEventTime: typeof j.iyziEventTime === "number" ? j.iyziEventTime : undefined,
  };
}

// HPP format: HMAC-SHA256(key = secretKey, data = secretKey + iyziEventType + iyziPaymentId + token
// + paymentConversationId + status), hex.
export function computeWebhookSignature(secretKey: string, p: WebhookPayload): string {
  const data = secretKey + p.iyziEventType + p.iyziPaymentId + p.token + p.paymentConversationId + p.status;
  return createHmac("sha256", secretKey).update(data, "utf8").digest("hex");
}

// Constant-time comparison of the received header with the expected hex digest.
export function verifyWebhookSignature(secretKey: string, p: WebhookPayload, header: string | null): boolean {
  if (!header) return false;
  const expected = Buffer.from(computeWebhookSignature(secretKey, p), "utf8");
  const received = Buffer.from(header.trim().toLowerCase(), "utf8");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined);
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export type InitializeResult =
  | { ok: true; token: string; paymentPageUrl: string | undefined }
  | { ok: false; reason: string };

// iyzico's hosted page lives on *.iyzipay.com (docs example: sandbox-cfpayment.iyzipay.com).
export function isTrustedPaymentPageUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && (u.hostname.endsWith(".iyzipay.com") || u.hostname.endsWith(".iyzico.com"));
  } catch {
    return false;
  }
}

export function parseInitializeResponse(json: unknown): InitializeResult {
  if (!isObj(json)) return { ok: false, reason: "invalid_response" };
  if (json.status !== "success") return { ok: false, reason: `iyzico_${str(json.errorCode) ?? "error"}` };
  const token = str(json.token);
  if (!token) return { ok: false, reason: "missing_token" };
  const url = str(json.paymentPageUrl);
  return { ok: true, token, paymentPageUrl: url && isTrustedPaymentPageUrl(url) ? url : undefined };
}

export type RetrieveResult =
  | {
      kind: "response";
      status: "success" | "failure";
      errorCode?: string;
      conversationId?: string;
      basketId?: string;
      paidPrice?: unknown;
      currency?: string;
      paymentId?: string;
      paymentStatus?: string;
      fraudStatus?: number;
    }
  | { kind: "invalid" };

export function parseRetrieveResponse(json: unknown): RetrieveResult {
  if (!isObj(json) || (json.status !== "success" && json.status !== "failure")) return { kind: "invalid" };
  const fraud = typeof json.fraudStatus === "number" ? json.fraudStatus : Number(json.fraudStatus);
  const pid = json.paymentId;
  return {
    kind: "response",
    status: json.status,
    errorCode: str(json.errorCode),
    conversationId: str(json.conversationId),
    basketId: str(json.basketId),
    paidPrice: json.paidPrice,
    currency: str(json.currency),
    paymentId: typeof pid === "number" ? String(pid) : str(pid),
    paymentStatus: str(json.paymentStatus),
    fraudStatus: Number.isFinite(fraud) ? fraud : undefined,
  };
}

import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeWebhookSignature, parseWebhookPayload } from "@/lib/payments/iyzico/webhook";

vi.mock("server-only", () => ({}));
const createAdminClient = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));
const iyzicoPost = vi.fn();
vi.mock("@/lib/payments/iyzico/client", () => ({
  iyzicoPost: (...a: unknown[]) => iyzicoPost(...a),
  IyzicoTransportError: class extends Error {},
}));

import { POST } from "./route";
import { IyzicoTransportError } from "@/lib/payments/iyzico/client";

const PID = "11111111-1111-4111-8111-111111111111";
const body = {
  paymentConversationId: PID, merchantId: "m", token: "tok", status: "SUCCESS",
  iyziEventType: "CHECKOUT_FORM_AUTH", iyziPaymentId: 987,
};
const retrieveOk = {
  status: "success", conversationId: PID, basketId: PID, paidPrice: 100, currency: "GBP",
  paymentId: 987, paymentStatus: "SUCCESS", fraudStatus: 1,
};
const sign = (b: typeof body) => computeWebhookSignature("sek", parseWebhookPayload(b)!);
const req = (b: unknown, sig?: string | null) =>
  new Request("http://x/api/payments/iyzico/webhook", {
    method: "POST",
    headers: sig === null ? {} : { "X-IYZ-SIGNATURE-V3": sig ?? sign(b as typeof body) },
    body: typeof b === "string" ? b : JSON.stringify(b),
  });

function fakeAdmin(row: Record<string, unknown> | null, rpcData: unknown = { status: "settled" }) {
  const rpc = vi.fn(async () => ({ data: rpcData, error: null }));
  const from = vi.fn(() => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
  }));
  createAdminClient.mockReturnValue({ from, rpc });
  return { rpc, from };
}
const pending = { id: PID, status: "pending", amount_minor: 10000, currency: "GBP", failure_reason: null, provider_token: "tok" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("IYZICO_API_KEY", "api");
  vi.stubEnv("IYZICO_SECRET_KEY", "sek");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("iyzico webhook route", () => {
  it("bad or missing signature -> 401 and no DB access", async () => {
    for (const sig of ["deadbeef", "", null]) {
      expect((await POST(req(body, sig))).status).toBe(401);
    }
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(iyzicoPost).not.toHaveBeenCalled();
  });
  it("malformed bodies -> 400 without DB access", async () => {
    expect((await POST(req("not json", "x"))).status).toBe(400);
    expect((await POST(req({ ...body, token: undefined }, "x"))).status).toBe(400);
    expect(createAdminClient).not.toHaveBeenCalled();
  });
  it("missing configuration -> 503", async () => {
    vi.stubEnv("IYZICO_SECRET_KEY", "");
    expect((await POST(req(body))).status).toBe(503);
  });
  it("settles a verified success via the RPC and returns 200", async () => {
    const a = fakeAdmin(pending);
    iyzicoPost.mockResolvedValue(retrieveOk);
    expect((await POST(req(body))).status).toBe(200);
    expect(iyzicoPost).toHaveBeenCalledTimes(1);
    expect(a.rpc).toHaveBeenCalledWith("settle_payment_success", { p_payment_id: PID, p_provider_payment_id: "987" });
  });
  it("does not trust the payload for money: amount mismatch from retrieve fails the payment", async () => {
    const a = fakeAdmin(pending, { status: "failed" });
    iyzicoPost.mockResolvedValue({ ...retrieveOk, paidPrice: 1 });
    expect((await POST(req(body))).status).toBe(200);
    expect(a.rpc).toHaveBeenCalledWith("fail_payment", { p_payment_id: PID, p_reason: "amount_mismatch" });
  });
  it("duplicate for an already settled payment -> 200, no iyzico call, no RPC", async () => {
    const a = fakeAdmin({ ...pending, status: "succeeded" });
    expect((await POST(req(body))).status).toBe(200);
    expect(iyzicoPost).not.toHaveBeenCalled();
    expect(a.rpc).not.toHaveBeenCalled();
  });
  it("unknown payment -> 200 (stop retries), nothing changes", async () => {
    const a = fakeAdmin(null);
    expect((await POST(req(body))).status).toBe(200);
    expect(a.rpc).not.toHaveBeenCalled();
  });
  it("valid signature but other event type or non-SUCCESS status -> 200 without DB access", async () => {
    for (const b of [{ ...body, iyziEventType: "BALANCE" }, { ...body, status: "FAILURE" }]) {
      expect((await POST(req(b))).status).toBe(200);
    }
    expect(createAdminClient).not.toHaveBeenCalled();
  });
  it("iyzico unreachable -> 503 so iyzico retries", async () => {
    fakeAdmin(pending);
    iyzicoPost.mockRejectedValue(new IyzicoTransportError("down"));
    expect((await POST(req(body))).status).toBe(503);
  });
  it("database failure -> 500 so iyzico retries", async () => {
    createAdminClient.mockReturnValue({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: "x" } }) }) }) }),
    });
    expect((await POST(req(body))).status).toBe(500);
  });
  it("never logs secrets or the token", async () => {
    fakeAdmin(pending, { status: "conflict" });
    iyzicoPost.mockResolvedValue(retrieveOk);
    await POST(req(body));
    expect(JSON.stringify((console.error as unknown as { mock: { calls: unknown[] } }).mock.calls)).not.toMatch(/sek|tok/);
  });
});

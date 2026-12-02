import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import {
  generateCode,
  hashCode,
  RateLimitError,
  requestPhoneCodeWith,
  supabaseStore,
  verifyPhoneCodeWith,
  type PhoneCodeStore,
  type StartResult,
  type VerifyResult,
} from "./verification";

const NOW = 1_800_000_000_000;

describe("generateCode", () => {
  it("is always 6 digits", () => {
    for (let i = 0; i < 500; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });
});

describe("hashCode", () => {
  it("is deterministic hex HMAC and depends on the secret", () => {
    const a = hashCode("123456", "secret-a");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCode("123456", "secret-a")).toBe(a);
    expect(hashCode("123456", "secret-b")).not.toBe(a);
    expect(hashCode("123457", "secret-a")).not.toBe(a);
    expect(a).not.toContain("123456");
  });
});

function fakeStore(start: StartResult = { status: "sent", id: "row-1" }, verify: VerifyResult = { status: "ok" }) {
  const calls: string[] = [];
  const starts: Parameters<PhoneCodeStore["start"]>[0][] = [];
  const verifies: Parameters<PhoneCodeStore["verify"]>[0][] = [];
  const store: PhoneCodeStore = {
    start: async (a) => (calls.push("start"), starts.push(a), start),
    verify: async (a) => (calls.push("verify"), verifies.push(a), verify),
    invalidate: async (id) => void calls.push(`invalidate:${id}`),
    pendingPhone: async () => null,
  };
  return { store, calls, starts, verifies };
}

describe("requestPhoneCodeWith", () => {
  it("stores only the hash, expires in 10 min, then sends the plain code", async () => {
    const { store, calls, starts } = fakeStore();
    const sendVerificationCode = vi.fn(async () => {});
    await requestPhoneCodeWith(
      { store, sender: { sendVerificationCode }, secret: "s", now: () => NOW, generate: () => "004211" },
      "user-1",
      "+447700900123",
    );
    expect(calls).toEqual(["start"]);
    expect(starts[0].codeHash).toBe(hashCode("004211", "s"));
    expect(JSON.stringify(starts[0])).not.toContain("004211");
    expect(Date.parse(starts[0].expiresAt) - NOW).toBe(600_000);
    expect(sendVerificationCode).toHaveBeenCalledWith("+447700900123", "004211");
  });

  it("throws RateLimitError and sends nothing when the database limits", async () => {
    const { store } = fakeStore({ status: "rate_limited", retry_after_seconds: 50 });
    const sendVerificationCode = vi.fn(async () => {});
    const err = await requestPhoneCodeWith(
      { store, sender: { sendVerificationCode }, secret: "s", now: () => NOW },
      "u",
      "+447700900123",
    ).catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.retryAfterSeconds).toBe(50);
    expect(sendVerificationCode).not.toHaveBeenCalled();
  });

  it("invalidates the stored code when sending fails", async () => {
    const { store, calls } = fakeStore();
    await expect(
      requestPhoneCodeWith(
        {
          store,
          sender: { sendVerificationCode: async () => Promise.reject(new Error("boom")) },
          secret: "s",
          now: () => NOW,
        },
        "u",
        "+447700900123",
      ),
    ).rejects.toThrow("boom");
    expect(calls).toEqual(["start", "invalidate:row-1"]);
  });
});

describe("verifyPhoneCodeWith", () => {
  it("sends only the HMAC of the code to the database and returns its result", async () => {
    const { store, verifies } = fakeStore(undefined, { status: "wrong", remaining_attempts: 3 });
    const r = await verifyPhoneCodeWith({ store, secret: "s" }, "u", "+447700900123", "123456");
    expect(r).toEqual({ status: "wrong", remaining_attempts: 3 });
    expect(verifies[0]).toEqual({ userId: "u", phone: "+447700900123", codeHash: hashCode("123456", "s") });
    expect(JSON.stringify(verifies[0])).not.toContain('"123456"');
  });
});

describe("supabaseStore rpc mapping", () => {
  const client = (data: unknown, error: unknown = null) =>
    ({ rpc: vi.fn(async () => ({ data, error })) }) as unknown as Parameters<typeof supabaseStore>[0];

  it("passes through valid statuses", async () => {
    const s = supabaseStore(client({ status: "sent", id: "x" }));
    expect(await s.start({ userId: "u", phone: "+1", codeHash: "h", expiresAt: "t" })).toEqual({ status: "sent", id: "x" });
  });
  it("throws on rpc errors and unknown statuses", async () => {
    await expect(
      supabaseStore(client(null, { message: "x" })).verify({ userId: "u", phone: "+1", codeHash: "h" }),
    ).rejects.toThrow();
    await expect(
      supabaseStore(client({ status: "bogus" })).verify({ userId: "u", phone: "+1", codeHash: "h" }),
    ).rejects.toThrow();
  });
});

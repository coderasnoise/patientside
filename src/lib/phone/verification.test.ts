import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import {
  decideRateLimit,
  generateCode,
  hashCode,
  RateLimitError,
  requestPhoneCodeWith,
  type PhoneCodeStore,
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

describe("decideRateLimit", () => {
  it("allows the first send", () => {
    expect(decideRateLimit([], NOW)).toEqual({ allowed: true });
  });
  it("blocks a second send within 60 s", () => {
    expect(decideRateLimit([NOW - 20_000], NOW)).toEqual({ allowed: false, retryAfterSeconds: 40 });
  });
  it("allows after 60 s", () => {
    expect(decideRateLimit([NOW - 61_000], NOW)).toEqual({ allowed: true });
  });
  it("blocks the 6th send within an hour", () => {
    const sends = [5, 10, 20, 30, 40].map((m) => NOW - m * 60_000);
    // oldest of the five is 40 min ago -> frees up in 20 min.
    expect(decideRateLimit(sends, NOW)).toEqual({ allowed: false, retryAfterSeconds: 20 * 60 });
  });
  it("allows 5 sends spread over an hour and ignores older ones", () => {
    const sends = [2, 15, 25, 35, 61, 90].map((m) => NOW - m * 60_000);
    expect(decideRateLimit(sends, NOW)).toEqual({ allowed: true });
  });
});

function fakeStore(sends: number[] = []) {
  const calls: string[] = [];
  const rows: Parameters<PhoneCodeStore["insert"]>[0][] = [];
  const store: PhoneCodeStore = {
    listSendTimes: async () => sends,
    invalidateUnconsumed: async () => void calls.push("invalidate"),
    insert: async (r) => void (calls.push("insert"), rows.push(r)),
  };
  return { store, calls, rows };
}

describe("requestPhoneCodeWith", () => {
  it("stores only the hash, expires in 10 min, then sends the plain code", async () => {
    const { store, calls, rows } = fakeStore();
    const sendVerificationCode = vi.fn(async () => {});
    await requestPhoneCodeWith(
      { store, sender: { sendVerificationCode }, secret: "s", now: () => NOW, generate: () => "004211" },
      "user-1",
      "+447700900123",
    );
    expect(calls).toEqual(["invalidate", "insert"]);
    expect(rows[0].code_hash).toBe(hashCode("004211", "s"));
    expect(JSON.stringify(rows[0])).not.toContain("004211");
    expect(Date.parse(rows[0].expires_at) - NOW).toBe(600_000);
    expect(sendVerificationCode).toHaveBeenCalledWith("+447700900123", "004211");
  });

  it("throws RateLimitError and sends nothing when limited", async () => {
    const { store, calls } = fakeStore([NOW - 10_000]);
    const sendVerificationCode = vi.fn(async () => {});
    const err = await requestPhoneCodeWith(
      { store, sender: { sendVerificationCode }, secret: "s", now: () => NOW },
      "u",
      "+447700900123",
    ).catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.retryAfterSeconds).toBe(50);
    expect(calls).toEqual([]);
    expect(sendVerificationCode).not.toHaveBeenCalled();
  });

  it("invalidates the code again when sending fails", async () => {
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
    expect(calls).toEqual(["invalidate", "insert", "invalidate"]);
  });
});

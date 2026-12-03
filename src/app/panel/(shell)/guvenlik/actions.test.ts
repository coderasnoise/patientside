import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const requireStaff = vi.fn();
const getMfaStatus = vi.fn();
vi.mock("@/lib/staff/context", () => ({
  requireStaff: (o: unknown) => requireStaff(o),
  getMfaStatus: () => getMfaStatus(),
}));
const challengeAndVerify = vi.fn();
const unenroll = vi.fn();
const createClient = vi.fn(async () => ({ auth: { mfa: { challengeAndVerify, unenroll } } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { disableMfaAction, verifyEnrollAction } from "./actions";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const FACTOR = "11111111-2222-3333-4444-555555555555";

beforeEach(() => {
  vi.resetAllMocks();
  createClient.mockImplementation(async () => ({ auth: { mfa: { challengeAndVerify, unenroll } } }));
  vi.unstubAllEnvs();
});

describe("verifyEnrollAction", () => {
  it("rejects malformed codes without calling Supabase", async () => {
    for (const code of ["", "12345", "abcdef", "1234567"]) {
      const res = await verifyEnrollAction(undefined, form({ code, factorId: FACTOR }));
      expect(res?.fieldError).toMatch(/6 haneli/);
    }
    expect(challengeAndVerify).not.toHaveBeenCalled();
  });
  it("rejects a missing or odd factor id", async () => {
    const res = await verifyEnrollAction(undefined, form({ code: "123456", factorId: "../x" }));
    expect(res?.error).toBeTruthy();
    expect(challengeAndVerify).not.toHaveBeenCalled();
  });
  it("shows a friendly error for a wrong code and never echoes it", async () => {
    challengeAndVerify.mockResolvedValue({ error: { code: "mfa_verification_failed", status: 400 } });
    const res = await verifyEnrollAction(undefined, form({ code: "123 456", factorId: FACTOR }));
    expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: FACTOR, code: "123456" });
    expect(res?.error).toMatch(/Kod doğru değil/);
    expect(JSON.stringify(res)).not.toContain("123456");
  });
  it("redirects on success", async () => {
    challengeAndVerify.mockResolvedValue({ data: {}, error: null });
    await expect(verifyEnrollAction(undefined, form({ code: "123456", factorId: FACTOR }))).rejects.toThrow(
      "REDIRECT:/panel/guvenlik?durum=acildi",
    );
  });
  it("is reachable at aal1: asks the guard to skip the second factor on this path", async () => {
    await verifyEnrollAction(undefined, form({ code: "x", factorId: FACTOR }));
    expect(requireStaff).toHaveBeenCalledWith({ path: "/panel/guvenlik" });
  });
});

describe("disableMfaAction", () => {
  it("refuses when 2FA is required", async () => {
    vi.stubEnv("REQUIRE_STAFF_MFA", "true");
    const res = await disableMfaAction(undefined, form({ code: "123456" }));
    expect(res?.error).toMatch(/zorunlu/);
    expect(unenroll).not.toHaveBeenCalled();
  });
  it("re-verifies a current code before unenrolling", async () => {
    getMfaStatus.mockResolvedValue({ factorId: FACTOR });
    challengeAndVerify.mockResolvedValue({ error: { code: "mfa_verification_failed" } });
    const res = await disableMfaAction(undefined, form({ code: "000000" }));
    expect(res?.error).toBeTruthy();
    expect(unenroll).not.toHaveBeenCalled();

    challengeAndVerify.mockResolvedValue({ error: null });
    unenroll.mockResolvedValue({ error: null });
    await expect(disableMfaAction(undefined, form({ code: "123456" }))).rejects.toThrow("REDIRECT:/panel/guvenlik?durum=kapandi");
    expect(unenroll).toHaveBeenCalledWith({ factorId: FACTOR });
  });
  it("rejects malformed codes without calling Supabase", async () => {
    const res = await disableMfaAction(undefined, form({ code: "12" }));
    expect(res?.fieldError).toBeTruthy();
    expect(challengeAndVerify).not.toHaveBeenCalled();
  });
});

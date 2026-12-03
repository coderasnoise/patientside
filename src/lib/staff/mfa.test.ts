import { describe, expect, it } from "vitest";
import {
  decideMfaStep,
  isMfaExemptPath,
  mfaErrorMessage,
  normalizeTotpCode,
  panelNextPath,
  qrImageSrc,
  type MfaDecisionInput,
} from "./mfa";

const base: MfaDecisionInput = { aal: "aal1", nextAal: "aal1", hasVerifiedFactor: false, enforced: false, path: "/panel" };

describe("decideMfaStep", () => {
  it("flag off, no factor: unchanged behaviour", () => {
    expect(decideMfaStep(base)).toBe("ok");
  });
  it("flag off, factor enrolled, aal1: still asks for the code", () => {
    expect(decideMfaStep({ ...base, hasVerifiedFactor: true, nextAal: "aal2" })).toBe("challenge");
  });
  it("flag off, nextAal aal2 alone is enough to challenge", () => {
    expect(decideMfaStep({ ...base, nextAal: "aal2", hasVerifiedFactor: null })).toBe("challenge");
  });
  it("aal2 session is always ok", () => {
    expect(decideMfaStep({ ...base, aal: "aal2", nextAal: "aal2", hasVerifiedFactor: true, enforced: true })).toBe("ok");
  });
  it("flag on, no factor: enrol first", () => {
    expect(decideMfaStep({ ...base, enforced: true })).toBe("enroll");
  });
  it("flag on, factor, aal1: challenge", () => {
    expect(decideMfaStep({ ...base, enforced: true, hasVerifiedFactor: true, nextAal: "aal2" })).toBe("challenge");
  });
  it("fails closed when the flag is on and lookups failed", () => {
    expect(decideMfaStep({ aal: null, nextAal: null, hasVerifiedFactor: null, enforced: true, path: "/panel" })).toBe("challenge");
    expect(decideMfaStep({ ...base, enforced: true, hasVerifiedFactor: null })).toBe("challenge");
    expect(decideMfaStep({ ...base, enforced: true, aal: null })).toBe("challenge");
  });
  it("flag off and lookups failed: ok (unchanged)", () => {
    expect(decideMfaStep({ aal: null, nextAal: null, hasVerifiedFactor: null, enforced: false, path: "/panel" })).toBe("ok");
  });
  it("security and challenge pages stay reachable at aal1 (no redirect loops)", () => {
    for (const path of ["/panel/guvenlik", "/panel/mfa-dogrula"]) {
      expect(decideMfaStep({ ...base, enforced: true, path })).toBe("ok");
      expect(decideMfaStep({ ...base, enforced: true, hasVerifiedFactor: true, nextAal: "aal2", path })).toBe("ok");
      expect(decideMfaStep({ aal: null, nextAal: null, hasVerifiedFactor: null, enforced: true, path })).toBe("ok");
    }
  });
});

describe("isMfaExemptPath", () => {
  it("matches the two pages, with query or trailing slash, but not look-alikes", () => {
    expect(isMfaExemptPath("/panel/guvenlik")).toBe(true);
    expect(isMfaExemptPath("/panel/guvenlik/")).toBe(true);
    expect(isMfaExemptPath("/panel/mfa-dogrula?next=/panel")).toBe(true);
    expect(isMfaExemptPath("/panel/guvenlikx")).toBe(false);
    expect(isMfaExemptPath("/panel/hastalar")).toBe(false);
    expect(isMfaExemptPath("/panel")).toBe(false);
    expect(isMfaExemptPath(undefined)).toBe(false);
  });
});

describe("normalizeTotpCode", () => {
  it("accepts 6 digits, with spaces as shown by authenticator apps", () => {
    expect(normalizeTotpCode("123456")).toBe("123456");
    expect(normalizeTotpCode(" 123 456 ")).toBe("123456");
    expect(normalizeTotpCode("012345")).toBe("012345");
  });
  it("rejects everything else", () => {
    for (const v of ["", "12345", "1234567", "12345a", "abcdef", "12.456", null, undefined, 123456]) {
      expect(normalizeTotpCode(v)).toBeNull();
    }
  });
});

describe("mfaErrorMessage", () => {
  it("maps known codes to Turkish and never echoes input", () => {
    expect(mfaErrorMessage({ code: "mfa_verification_failed" })).toMatch(/Kod doğru değil/);
    expect(mfaErrorMessage({ status: 429 })).toMatch(/Çok fazla deneme/);
    expect(mfaErrorMessage({ code: "something_new" })).toMatch(/tekrar deneyin/);
    expect(mfaErrorMessage(null)).toMatch(/tekrar deneyin/);
  });
});

describe("qrImageSrc", () => {
  it("keeps an SVG data URI, wraps bare SVG, refuses anything else", () => {
    expect(qrImageSrc("data:image/svg+xml;utf-8,<svg></svg>")).toBe("data:image/svg+xml;utf-8,<svg></svg>");
    expect(qrImageSrc("<svg xmlns='x'></svg>")).toMatch(/^data:image\/svg\+xml;utf-8,%3Csvg/);
    expect(qrImageSrc("https://evil.example/qr.png")).toBeNull();
    expect(qrImageSrc("javascript:alert(1)")).toBeNull();
    expect(qrImageSrc(undefined)).toBeNull();
  });
});

describe("panelNextPath", () => {
  it("only returns panel pages", () => {
    expect(panelNextPath("/panel/hastalar?x=1")).toBe("/panel/hastalar?x=1");
    expect(panelNextPath("/panel")).toBe("/panel");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/account", "/panelx", "", null, undefined]) {
      expect(panelNextPath(bad)).toBe("/panel");
    }
  });
});

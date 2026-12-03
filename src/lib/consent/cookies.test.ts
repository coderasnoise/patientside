import { describe, expect, it } from "vitest";
import {
  ACCEPT_ALL,
  buildConsentCookie,
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_SECONDS,
  isCategoryGranted,
  parseConsent,
  readConsentValue,
  REJECT_NON_ESSENTIAL,
  serializeConsent,
} from "./cookies";

const NOW = 1_800_000_000_000;

describe("serialize and parse", () => {
  it("round-trips a choice", () => {
    const raw = serializeConsent({ analytics: true, marketing: false }, NOW);
    expect(parseConsent(raw, NOW + 1000)).toEqual({ v: 1, analytics: true, marketing: false, ts: NOW });
  });
  it("rejects garbage and wrong shapes", () => {
    const enc = (o: unknown) => encodeURIComponent(JSON.stringify(o));
    for (const bad of [
      undefined,
      null,
      "",
      "%E0%A4%A",
      "not json",
      "x".repeat(600),
      enc(null),
      enc([]),
      enc("str"),
      enc({ v: 2, analytics: true, marketing: true, ts: NOW }),
      enc({ v: 1, analytics: "true", marketing: true, ts: NOW }),
      enc({ v: 1, analytics: true, marketing: 1, ts: NOW }),
      enc({ v: 1, analytics: true, marketing: true }),
      enc({ v: 1, analytics: true, marketing: true, ts: "now" }),
      enc({ v: 1, analytics: true, marketing: true, ts: NOW + 3_600_000 }),
    ]) {
      expect(parseConsent(bad as string | null | undefined, NOW)).toBeNull();
    }
  });
  it("treats a choice older than six months as no choice", () => {
    const raw = serializeConsent(ACCEPT_ALL, NOW);
    expect(parseConsent(raw, NOW + (CONSENT_MAX_AGE_SECONDS - 10) * 1000)).not.toBeNull();
    expect(parseConsent(raw, NOW + (CONSENT_MAX_AGE_SECONDS + 10) * 1000)).toBeNull();
  });
  it("ignores unknown extra fields", () => {
    const raw = encodeURIComponent(JSON.stringify({ v: 1, analytics: false, marketing: true, ts: NOW, x: 1 }));
    expect(parseConsent(raw, NOW)).toEqual({ v: 1, analytics: false, marketing: true, ts: NOW });
  });
});

describe("readConsentValue", () => {
  it("finds the cookie among others", () => {
    expect(readConsentValue(`a=1; ${CONSENT_COOKIE}=abc; b=2`)).toBe("abc");
  });
  it("does not match a cookie with a similar name, and handles empty input", () => {
    expect(readConsentValue(`x_${CONSENT_COOKIE}=abc`)).toBeNull();
    expect(readConsentValue("")).toBeNull();
    expect(readConsentValue(null)).toBeNull();
  });
});

describe("buildConsentCookie", () => {
  it("sets path, six month max age and SameSite=Lax", () => {
    const c = buildConsentCookie(REJECT_NON_ESSENTIAL, { secure: false, now: NOW });
    expect(c).toContain(`${CONSENT_COOKIE}=`);
    expect(c).toContain("Path=/");
    expect(c).toContain(`Max-Age=${CONSENT_MAX_AGE_SECONDS}`);
    expect(c).toContain("SameSite=Lax");
    expect(c).not.toContain("Secure");
    expect(CONSENT_MAX_AGE_SECONDS).toBeLessThanOrEqual(60 * 60 * 24 * 184);
  });
  it("adds Secure when asked", () => {
    expect(buildConsentCookie(ACCEPT_ALL, { secure: true })).toMatch(/; Secure$/);
  });
  it("the value carries no characters that break a cookie", () => {
    const value = buildConsentCookie(ACCEPT_ALL, { secure: false }).split(";")[0].split("=")[1];
    expect(value).not.toMatch(/[;,\s"]/);
  });
});

describe("isCategoryGranted", () => {
  it("always grants necessary", () => {
    expect(isCategoryGranted(null, "necessary")).toBe(true);
  });
  it("grants nothing else without a valid choice", () => {
    expect(isCategoryGranted(null, "analytics")).toBe(false);
    expect(isCategoryGranted(null, "marketing")).toBe(false);
  });
  it("follows the stored choice per category", () => {
    const c = { v: 1 as const, analytics: true, marketing: false, ts: NOW };
    expect(isCategoryGranted(c, "analytics")).toBe(true);
    expect(isCategoryGranted(c, "marketing")).toBe(false);
  });
});

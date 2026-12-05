import { describe, expect, it } from "vitest";
import { buildCspReportOnly, buildSecurityHeaders, supabaseOrigin } from "./headers";

const get = (name: string, opts = {}) => buildSecurityHeaders(opts).find((h) => h.key === name)?.value;

describe("supabaseOrigin", () => {
  it("reduces the URL to its origin and tolerates garbage", () => {
    expect(supabaseOrigin("https://abc.supabase.co/rest/v1/")).toBe("https://abc.supabase.co");
    expect(supabaseOrigin("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321");
    for (const bad of [undefined, "", "  ", "not a url", "javascript:alert(1)", "ftp://x.y"]) {
      expect(supabaseOrigin(bad)).toBeNull();
    }
  });
});

describe("security headers", () => {
  it("sets the fixed headers", () => {
    expect(get("X-Content-Type-Options")).toBe("nosniff");
    expect(get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(get("X-Frame-Options")).toBe("DENY");
    expect(get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=(), payment=()");
    expect(get("Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
  });
  it("never sets cross-origin isolation headers (they could break the iyzico redirect/callback)", () => {
    const keys = buildSecurityHeaders({ supabaseUrl: "https://a.supabase.co" }).map((h) => h.key.toLowerCase());
    expect(keys).not.toContain("cross-origin-opener-policy");
    expect(keys).not.toContain("cross-origin-embedder-policy");
    expect(keys).not.toContain("cross-origin-resource-policy");
  });
  it("sends the CSP as report-only, never enforcing", () => {
    const keys = buildSecurityHeaders().map((h) => h.key);
    expect(keys).toContain("Content-Security-Policy-Report-Only");
    expect(keys).not.toContain("Content-Security-Policy");
  });
});

describe("buildCspReportOnly", () => {
  it("allows self, the Supabase origin and nothing else", () => {
    const csp = buildCspReportOnly({ supabaseUrl: "https://abc.supabase.co/x" });
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
    expect(csp).toContain("media-src 'self' blob: https://abc.supabase.co");
    expect(csp).toContain("img-src 'self' data: blob: https://abc.supabase.co");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/\*/);
    expect(csp).not.toContain("iyzipay");
  });
  it("omits the Supabase origin when the URL is missing", () => {
    const csp = buildCspReportOnly({});
    expect(csp).toContain("connect-src 'self'; ");
    expect(csp).not.toContain("undefined");
  });
  it("allows unsafe-eval only in development", () => {
    expect(buildCspReportOnly({ dev: true })).toContain("'unsafe-eval'");
    expect(buildCspReportOnly({ dev: false })).not.toContain("'unsafe-eval'");
  });
});

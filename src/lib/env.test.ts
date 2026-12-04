import { describe, expect, it } from "vitest";
import { getAnthropicApiKey, getIyzicoCallbackUrl, getIyzicoEnv, getServiceRoleKey, getSiteUrl, getSupabasePublicEnv, isStaffMfaRequired } from "./env";

describe("getSupabasePublicEnv", () => {
  it("names the missing URL variable", () => {
    expect(() => getSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_ANON_KEY: "x" })).toThrow(
      "NEXT_PUBLIC_SUPABASE_URL",
    );
  });
  it("names the missing anon key variable", () => {
    expect(() => getSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://a.b" })).toThrow(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  });
  it("treats empty strings as missing", () => {
    expect(() =>
      getSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "x" }),
    ).toThrow("NEXT_PUBLIC_SUPABASE_URL");
  });
  it("returns values when all present", () => {
    expect(
      getSupabasePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://a.b",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "k",
      }),
    ).toEqual({ url: "https://a.b", anonKey: "k" });
  });
});

describe("getServiceRoleKey", () => {
  it("throws naming the variable", () => {
    expect(() => getServiceRoleKey({})).toThrow("SUPABASE_SERVICE_ROLE_KEY");
  });
  it("returns the key when present", () => {
    expect(getServiceRoleKey({ SUPABASE_SERVICE_ROLE_KEY: "s" })).toBe("s");
  });
});

describe("iyzico env", () => {
  it("defaults to the sandbox base URL and requires keys", () => {
    expect(getIyzicoEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b" }).baseUrl).toBe("https://sandbox-api.iyzipay.com");
    expect(() => getIyzicoEnv({ IYZICO_API_KEY: "a" })).toThrow("IYZICO_SECRET_KEY");
    expect(getIyzicoEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b", IYZICO_BASE_URL: "https://api.iyzipay.com/" }).baseUrl).toBe("https://api.iyzipay.com");
  });
  it("site url is required and trimmed", () => {
    expect(() => getSiteUrl({})).toThrow("NEXT_PUBLIC_SITE_URL");
    expect(getSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://x.test/" })).toBe("https://x.test");
  });
});

describe("getIyzicoCallbackUrl", () => {
  const site = { NEXT_PUBLIC_SITE_URL: "https://x.test/" };
  it("is the plain callback outside preview", () => {
    expect(getIyzicoCallbackUrl({ ...site, VERCEL_ENV: "production", VERCEL_AUTOMATION_BYPASS_SECRET: "s" })).toBe(
      "https://x.test/api/payments/iyzico/callback",
    );
    expect(getIyzicoCallbackUrl(site)).toBe("https://x.test/api/payments/iyzico/callback");
  });
  it("adds the protection bypass on preview when the secret is set", () => {
    expect(getIyzicoCallbackUrl({ ...site, VERCEL_ENV: "preview", VERCEL_AUTOMATION_BYPASS_SECRET: "s" })).toBe(
      "https://x.test/api/payments/iyzico/callback?x-vercel-protection-bypass=s",
    );
    expect(getIyzicoCallbackUrl({ ...site, VERCEL_ENV: "preview" })).toBe("https://x.test/api/payments/iyzico/callback");
  });
});

describe("isStaffMfaRequired", () => {
  it("is on only for the exact string true", () => {
    expect(isStaffMfaRequired({ REQUIRE_STAFF_MFA: "true" })).toBe(true);
  });
  it.each(["TRUE", "True", "1", "yes", "", " true", "false"])("REQUIRE_STAFF_MFA=%j stays off", (v) => {
    expect(isStaffMfaRequired({ REQUIRE_STAFF_MFA: v })).toBe(false);
  });
  it("is off when unset", () => {
    expect(isStaffMfaRequired({})).toBe(false);
  });
});

describe("getAnthropicApiKey", () => {
  it("is optional and trims", () => {
    expect(getAnthropicApiKey({})).toBeUndefined();
    expect(getAnthropicApiKey({ ANTHROPIC_API_KEY: "  " })).toBeUndefined();
    expect(getAnthropicApiKey({ ANTHROPIC_API_KEY: " k " })).toBe("k");
  });
});

import { describe, expect, it } from "vitest";
import { getServiceRoleKey, getSupabasePublicEnv } from "./env";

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

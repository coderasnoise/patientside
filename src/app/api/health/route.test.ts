import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("GET /api/health with missing env", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns 500 naming the missing variable", async () => {
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      ok: false,
      error: "missing env: NEXT_PUBLIC_SUPABASE_URL",
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const createAdminClient = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));

import { GET } from "./route";

const req = (auth?: string) =>
  new Request("http://x/api/cron/abandon-payments", { headers: auth ? { authorization: auth } : {} });

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("abandon-payments cron route", () => {
  it("503 when CRON_SECRET is unset, without touching the DB", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(req("Bearer anything"))).status).toBe(503);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("401 without or with a wrong/malformed secret, without touching the DB", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    for (const h of [undefined, "Bearer wrong", "Bearer s3cret-extra", "s3cret", "Basic s3cret", "Bearer "]) {
      expect((await GET(req(h))).status).toBe(401);
    }
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("calls abandon_stale_payments with the correct secret and returns the count", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const rpc = vi.fn(async () => ({ data: 3, error: null }));
    createAdminClient.mockReturnValue({ rpc });
    const res = await GET(req("Bearer s3cret"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ abandoned: 3 });
    expect(rpc).toHaveBeenCalledWith("abandon_stale_payments");
  });

  it("500 on an rpc error, without leaking details", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    createAdminClient.mockReturnValue({ rpc: async () => ({ data: null, error: { code: "XX000", message: "boom" } }) });
    const res = await GET(req("Bearer s3cret"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("boom");
  });

  it("500 when the admin client cannot be created", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    createAdminClient.mockImplementation(() => {
      throw new Error("missing env");
    });
    expect((await GET(req("Bearer s3cret"))).status).toBe(500);
  });
});

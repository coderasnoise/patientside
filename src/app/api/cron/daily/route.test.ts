import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const createAdminClient = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));

import { GET } from "./route";

const req = (auth?: string) => new Request("http://x/api/cron/daily", { headers: auth ? { authorization: auth } : {} });

// Synthetic TCMB file (invented numbers).
const XML = `<Tarih_Date Tarih="03.12.2026" Date="12/03/2026">
<Currency CurrencyCode="EUR"><Unit>1</Unit><ForexBuying>46.5011</ForexBuying></Currency>
<Currency CurrencyCode="GBP"><Unit>1</Unit><ForexBuying>54.2210</ForexBuying></Currency></Tarih_Date>`;

function fakeAdmin(opts: { rpc?: { data: unknown; error: unknown }; upsertError?: unknown } = {}) {
  const upserts: Array<{ table: string; rows: unknown[]; options: unknown }> = [];
  const rpc = vi.fn(async () => opts.rpc ?? { data: 2, error: null });
  const deleteUser = vi.fn<(id: string) => Promise<{ error: unknown }>>(async () => ({ error: null }));
  const client = {
    rpc,
    auth: { admin: { deleteUser } },
    from: (table: string) => ({
      upsert: async (rows: unknown[], options: unknown) => {
        upserts.push({ table, rows, options });
        return { error: opts.upsertError ?? null };
      },
    }),
  };
  return { client, upserts, rpc, deleteUser };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("daily cron route", () => {
  it("503 without CRON_SECRET and 401 with a wrong one, never touching the DB or the network", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(req("Bearer s3cret"))).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "s3cret");
    for (const h of [undefined, "Bearer wrong", "s3cret", "Basic s3cret", "Bearer "]) {
      expect((await GET(req(h))).status).toBe(401);
    }
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("runs both jobs and reports per-job results", async () => {
    const { client, upserts, rpc } = fakeAdmin();
    createAdminClient.mockReturnValue(client);
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(XML, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await GET(req("Bearer s3cret"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.jobs.abandonPayments).toEqual({ ok: true, abandoned: 2 });
    expect(body.jobs.fxRates).toMatchObject({ ok: true, rateDate: "2026-12-03", currencies: ["GBP", "EUR"] });
    expect(rpc).toHaveBeenCalledWith("abandon_stale_payments");
    expect(rpc).toHaveBeenCalledWith("run_retention", { p_apply: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://www.tcmb.gov.tr/kurlar/today.xml");
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
    expect(upserts).toEqual([
      {
        table: "fx_rates",
        rows: [
          { rate_date: "2026-12-03", currency: "GBP", try_per_unit: 54.221, source: "tcmb" },
          { rate_date: "2026-12-03", currency: "EUR", try_per_unit: 46.5011, source: "tcmb" },
        ],
        options: { onConflict: "rate_date,currency", ignoreDuplicates: true },
      },
    ]);
    expect(JSON.stringify(body)).not.toContain("s3cret");
  });

  it("uses the date inside the XML (weekend: previous business day), never today's date", async () => {
    const { client, upserts } = fakeAdmin();
    createAdminClient.mockReturnValue(client);
    vi.stubGlobal("fetch", async () => new Response(XML.replace("03.12.2026", "27.11.2026"), { status: 200 }));
    const body = await (await GET(req("Bearer s3cret"))).json();
    expect(body.jobs.fxRates.rateDate).toBe("2026-11-27");
    expect((upserts[0].rows[0] as { rate_date: string }).rate_date).toBe("2026-11-27");
  });

  it("a TCMB failure does not stop the abandon job (and vice versa)", async () => {
    const a = fakeAdmin();
    createAdminClient.mockReturnValue(a.client);
    vi.stubGlobal("fetch", async () => {
      throw new Error("network down with secret-ish detail");
    });
    let res = await GET(req("Bearer s3cret"));
    let body = await res.json();
    expect(res.status).toBe(500);
    expect(body.jobs.abandonPayments).toEqual({ ok: true, abandoned: 2 });
    expect(body.jobs.fxRates).toEqual({ ok: false, error: "tcmb_unreachable" });
    expect(JSON.stringify(body)).not.toContain("secret-ish");

    // now the rpc fails but TCMB works
    const b = fakeAdmin({ rpc: { data: null, error: { code: "XX000", message: "boom" } } });
    createAdminClient.mockReturnValue(b.client);
    vi.stubGlobal("fetch", async () => new Response(XML, { status: 200 }));
    res = await GET(req("Bearer s3cret"));
    body = await res.json();
    expect(res.status).toBe(500);
    expect(body.jobs.abandonPayments).toEqual({ ok: false, error: "rpc_failed" });
    expect(body.jobs.fxRates.ok).toBe(true);
    expect(JSON.stringify(body)).not.toContain("boom");
    expect(b.upserts).toHaveLength(1);
  });

  it("reports TCMB http errors, unparseable files and database errors with fixed codes", async () => {
    const a = fakeAdmin();
    createAdminClient.mockReturnValue(a.client);
    vi.stubGlobal("fetch", async () => new Response("nope", { status: 503 }));
    expect((await (await GET(req("Bearer s3cret"))).json()).jobs.fxRates).toEqual({ ok: false, error: "tcmb_http_error" });

    vi.stubGlobal("fetch", async () => new Response("<html>maintenance</html>", { status: 200 }));
    expect((await (await GET(req("Bearer s3cret"))).json()).jobs.fxRates).toEqual({ ok: false, error: "tcmb_no_date" });

    vi.stubGlobal("fetch", async () => new Response(`<Tarih_Date Tarih="03.12.2026"></Tarih_Date>`, { status: 200 }));
    expect((await (await GET(req("Bearer s3cret"))).json()).jobs.fxRates).toEqual({ ok: false, error: "tcmb_no_rates" });

    const failing = fakeAdmin({ upsertError: { code: "42501" } });
    createAdminClient.mockReturnValue(failing.client);
    vi.stubGlobal("fetch", async () => new Response(XML, { status: 200 }));
    expect((await (await GET(req("Bearer s3cret"))).json()).jobs.fxRates).toEqual({ ok: false, error: "db_failed" });
  });

  it("survives an admin client that cannot be created", async () => {
    createAdminClient.mockImplementation(() => {
      throw new Error("missing env");
    });
    vi.stubGlobal("fetch", async () => new Response(XML, { status: 200 }));
    const res = await GET(req("Bearer s3cret"));
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(body.jobs.abandonPayments).toEqual({ ok: false, error: "unexpected" });
    expect(body.jobs.fxRates).toEqual({ ok: false, error: "unexpected" });
  });

  describe("complete periods job", () => {
    const fxOk = () => vi.stubGlobal("fetch", async () => new Response(XML, { status: 200 }));

    it("reports counts only and runs before retention", async () => {
      const f = fakeAdmin();
      const rpc = vi.fn(async (name: string) =>
        name === "complete_expired_periods"
          ? { data: { periods_completed: 4, contacts_completed: 3 }, error: null }
          : { data: 0, error: null },
      );
      f.client.rpc = rpc as never;
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const body = await (await GET(req("Bearer s3cret"))).json();
      expect(body.jobs.completePeriods).toEqual({ ok: true, periodsCompleted: 4, contactsCompleted: 3 });
      const names = rpc.mock.calls.map((c) => (c as unknown as [string])[0]);
      expect(names.indexOf("complete_expired_periods")).toBeGreaterThanOrEqual(0);
      expect(names.indexOf("complete_expired_periods")).toBeLessThan(names.indexOf("run_retention"));
    });

    it("a failure is isolated, has a fixed code and no detail; retention still runs", async () => {
      const f = fakeAdmin();
      const rpc = vi.fn(async (name: string) =>
        name === "complete_expired_periods"
          ? { data: null, error: { code: "XX000", message: "secret detail" } }
          : { data: 0, error: null },
      );
      f.client.rpc = rpc as never;
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const res = await GET(req("Bearer s3cret"));
      const body = await res.json();
      expect(res.status).toBe(500);
      expect(body.jobs.completePeriods).toEqual({ ok: false, error: "rpc_failed" });
      expect(body.jobs.abandonPayments.ok).toBe(true);
      expect(body.jobs.fxRates.ok).toBe(true);
      expect(rpc).toHaveBeenCalledWith("run_retention", { p_apply: false });
      expect(JSON.stringify(body)).not.toContain("secret detail");
    });

    it("a throwing client is reported as unexpected and malformed data yields zeros", async () => {
      const f = fakeAdmin();
      f.client.rpc = vi.fn(async (name: string) => {
        if (name === "complete_expired_periods") throw new Error("boom with detail");
        return { data: 0, error: null };
      }) as never;
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      let body = await (await GET(req("Bearer s3cret"))).json();
      expect(body.jobs.completePeriods).toEqual({ ok: false, error: "unexpected" });
      expect(JSON.stringify(body)).not.toContain("boom");

      f.client.rpc = vi.fn(async () => ({ data: "garbage", error: null })) as never;
      body = await (await GET(req("Bearer s3cret"))).json();
      expect(body.jobs.completePeriods).toEqual({ ok: true, periodsCompleted: 0, contactsCompleted: 0 });
    });
  });

  describe("retention job", () => {
    const plan = {
      applied: false,
      stale_leads: { count: 3, ids: ["11111111-1111-1111-1111-111111111111"] },
      ended_patients: { count: 2, ids: ["22222222-2222-2222-2222-222222222222"] },
      stale_unpaid_accounts: 7,
      pending_auth_deletions: 1,
    };
    const applied = {
      applied: true,
      deleted_leads: 3,
      anonymized_patients: 2,
      skipped: 1,
      stale_unpaid_accounts: 7,
      auth_user_ids: ["aaaaaaaa-0000-0000-0000-000000000001", "aaaaaaaa-0000-0000-0000-000000000002"],
    };
    const fxOk = () => vi.stubGlobal("fetch", async () => new Response(XML, { status: 200 }));
    const rpcBy = (fn: string, ret: { data: unknown; error: unknown }) =>
      vi.fn(async (name: string) => (name === fn ? ret : { data: 0, error: null }));

    it("is a DRY RUN by default: apply false, counts only, no ids, no auth deletion", async () => {
      const f = fakeAdmin();
      f.client.rpc = rpcBy("run_retention", { data: plan, error: null }) as never;
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const body = await (await GET(req("Bearer s3cret"))).json();
      expect(body.jobs.retention).toEqual({
        ok: true, apply: false, staleLeads: 3, endedPatients: 2, staleUnpaidAccounts: 7, pendingAuthDeletions: 1,
      });
      expect(f.client.rpc).toHaveBeenCalledWith("run_retention", { p_apply: false });
      expect(f.deleteUser).not.toHaveBeenCalled();
      expect(JSON.stringify(body)).not.toMatch(/11111111|22222222|aaaaaaaa/);
    });

    it.each(["TRUE", "1", "yes", "", "false", " true"])("RETENTION_APPLY=%j stays a dry run", async (v) => {
      vi.stubEnv("RETENTION_APPLY", v);
      const f = fakeAdmin();
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      await GET(req("Bearer s3cret"));
      expect(f.client.rpc).toHaveBeenCalledWith("run_retention", { p_apply: false });
      expect(f.client.rpc).not.toHaveBeenCalledWith("run_retention", { p_apply: true });
    });

    it("RETENTION_APPLY=true applies, deletes the returned auth users, confirms them and reports counts only", async () => {
      vi.stubEnv("RETENTION_APPLY", "true");
      const f = fakeAdmin();
      const rpc = rpcBy("run_retention", { data: applied, error: null });
      f.client.rpc = rpc as never;
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const res = await GET(req("Bearer s3cret"));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(rpc).toHaveBeenCalledWith("run_retention", { p_apply: true });
      expect(f.deleteUser.mock.calls.map((c) => c[0])).toEqual(applied.auth_user_ids);
      expect(rpc).toHaveBeenCalledWith("confirm_auth_deletions", { p_user_ids: applied.auth_user_ids });
      expect(body.jobs.retention).toEqual({
        ok: true, apply: true, deletedLeads: 3, anonymizedPatients: 2, skipped: 1, staleUnpaidAccounts: 7,
        authUsersDeleted: 2, authUsersFailed: 0,
      });
      expect(JSON.stringify(body)).not.toContain("aaaaaaaa");
    });

    it("tolerates 'user not found' (counts as deleted) but reports other failures, keeping them queued", async () => {
      vi.stubEnv("RETENTION_APPLY", "true");
      const f = fakeAdmin();
      const rpc = rpcBy("run_retention", { data: applied, error: null });
      f.client.rpc = rpc as never;
      f.deleteUser.mockImplementationOnce(async () => ({ error: { status: 404, code: "user_not_found" } }));
      f.deleteUser.mockImplementationOnce(async () => ({ error: { status: 500, code: "unexpected_failure" } }));
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const res = await GET(req("Bearer s3cret"));
      const body = await res.json();
      expect(res.status).toBe(500);
      expect(body.jobs.retention).toEqual({ ok: false, error: "auth_delete_failed" });
      expect(rpc).toHaveBeenCalledWith("confirm_auth_deletions", { p_user_ids: [applied.auth_user_ids[0]] });
      // the other jobs are unaffected
      expect(body.jobs.fxRates.ok).toBe(true);
      expect(body.jobs.abandonPayments.ok).toBe(true);
    });

    it("an auth client that throws does not stop anything", async () => {
      vi.stubEnv("RETENTION_APPLY", "true");
      const f = fakeAdmin();
      f.client.rpc = rpcBy("run_retention", { data: applied, error: null }) as never;
      f.deleteUser.mockImplementation(async () => {
        throw new Error("network with user a@b.c");
      });
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const body = await (await GET(req("Bearer s3cret"))).json();
      expect(body.jobs.retention).toEqual({ ok: false, error: "auth_delete_failed" });
      expect(JSON.stringify(body)).not.toContain("a@b.c");
    });

    it("a failing retention rpc is reported with a fixed code, without detail, and does not stop the others", async () => {
      const f = fakeAdmin();
      f.client.rpc = rpcBy("run_retention", { data: null, error: { code: "XX000", message: "secret detail" } }) as never;
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      const res = await GET(req("Bearer s3cret"));
      const body = await res.json();
      expect(res.status).toBe(500);
      expect(body.jobs.retention).toEqual({ ok: false, error: "rpc_failed" });
      expect(body.jobs.fxRates.ok).toBe(true);
      expect(JSON.stringify(body)).not.toContain("secret detail");
    });

    it("never logs ids or personal data", async () => {
      vi.stubEnv("RETENTION_APPLY", "true");
      const f = fakeAdmin();
      f.client.rpc = rpcBy("run_retention", { data: applied, error: null }) as never;
      f.deleteUser.mockImplementation(async () => ({ error: { status: 500 } }));
      createAdminClient.mockReturnValue(f.client);
      fxOk();
      await GET(req("Bearer s3cret"));
      const logged = JSON.stringify((console.error as unknown as { mock: { calls: unknown[] } }).mock.calls);
      expect(logged).not.toContain("aaaaaaaa");
    });
  });
});

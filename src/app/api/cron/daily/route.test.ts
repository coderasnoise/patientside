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
  const client = {
    rpc,
    from: (table: string) => ({
      upsert: async (rows: unknown[], options: unknown) => {
        upserts.push({ table, rows, options });
        return { error: opts.upsertError ?? null };
      },
    }),
  };
  return { client, upserts, rpc };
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
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const getAdminAccess = vi.fn();
vi.mock("@/lib/staff/context", () => ({ getAdminAccess: () => getAdminAccess() }));
const createClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));

import { GET } from "./route";

const url = (qs: string) => new Request(`http://x/api/panel/payments-export${qs}`);
const OK = "?from=2026-03-01&to=2026-03-31";

type Call = { table: string; method: string; args: unknown[] };

// Chainable fake of the supabase query builder; awaiting it resolves to the configured result.
function fakeSupabase(opts: { payments?: unknown[][]; rates?: unknown[]; paymentsError?: boolean }) {
  const calls: Call[] = [];
  const pages = [...(opts.payments ?? [[]])];
  const client = {
    from(table: string) {
      const builder: Record<string, unknown> = {};
      for (const m of ["select", "lte", "or", "order", "range"]) {
        builder[m] = (...args: unknown[]) => {
          calls.push({ table, method: m, args });
          return builder;
        };
      }
      builder.then = (resolve: (v: unknown) => void) => {
        if (table === "fx_rates") return resolve({ data: opts.rates ?? [], error: null });
        if (opts.paymentsError) return resolve({ data: null, error: { code: "XX000" } });
        return resolve({ data: pages.shift() ?? [], error: null });
      };
      return builder;
    },
  };
  return { client, calls };
}

const payment = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  created_at: "2026-03-07T10:00:00Z",
  paid_at: "2026-03-07T12:00:00Z",
  provider_payment_id: "iyz-1",
  currency: "GBP",
  amount_minor: 12050,
  status: "succeeded",
  disputed: false,
  contacts: { full_name: "Ayşe Yılmaz", email: "ayse@example.com", phone_e164: "+447700900123" },
  packages: { name: "Paket A" },
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("payments export route", () => {
  it("401 when not signed in, 404 for everyone else, without touching the database", async () => {
    getAdminAccess.mockResolvedValue("login");
    expect((await GET(url(OK))).status).toBe(401);
    for (const a of ["forbidden", "admin_required"]) {
      getAdminAccess.mockResolvedValue(a);
      const res = await GET(url(OK));
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain("payments");
    }
    expect(createClient).not.toHaveBeenCalled();
  });

  it("403 for an admin whose session lacks the second factor, without touching the database", async () => {
    getAdminAccess.mockResolvedValue("mfa_required");
    const res = await GET(url(OK));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "mfa_required" });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("400 for invalid, reversed or too long ranges", async () => {
    getAdminAccess.mockResolvedValue("ok");
    for (const qs of ["", "?from=2026-03-01", "?from=2026-02-30&to=2026-03-01", "?from=2026-03-31&to=2026-03-01", "?from=2025-01-01&to=2026-03-01"]) {
      expect((await GET(url(qs))).status).toBe(400);
    }
    expect(createClient).not.toHaveBeenCalled();
  });

  it("streams a CSV with BOM, headers, escaped cells and an estimate", async () => {
    getAdminAccess.mockResolvedValue("ok");
    const { client, calls } = fakeSupabase({
      rates: [{ rate_date: "2026-03-06", currency: "GBP", try_per_unit: 40 }],
      payments: [
        [
          payment(),
          payment({
            id: "p2",
            status: "pending",
            paid_at: null,
            provider_payment_id: null,
            contacts: { full_name: '=HYPERLINK("http://evil","x")', email: "a,b@example.com", phone_e164: "+905551112233" },
          }),
        ],
      ],
    });
    createClient.mockResolvedValue(client);

    const res = await GET(url(OK));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="odemeler_2026-03-01_2026-03-31.csv"');
    expect(res.headers.get("cache-control")).toBe("no-store");

    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
    const lines = text.slice(1).split("\r\n");
    expect(lines[0]).toBe("Ödeme no,Tarih (İstanbul),iyzico ödeme no,Hasta adı,E-posta,Telefon,Paket,Para birimi,Tutar,Durum,İtirazlı,Tahmini TL");
    expect(lines[1]).toBe("p1,2026-03-07T15:00:00+03:00,iyz-1,Ayşe Yılmaz,ayse@example.com,'+447700900123,Paket A,GBP,120.50,Başarılı,hayır,4820.00");
    expect(lines[2]).toBe(
      `p2,2026-03-07T13:00:00+03:00,,"'=HYPERLINK(""http://evil"",""x"")","a,b@example.com",'+905551112233,Paket A,GBP,120.50,Beklemede,hayır,`,
    );
    expect(lines[3]).toBe("");

    // Istanbul day boundaries went to the query
    const or = calls.find((c) => c.method === "or")!.args[0] as string;
    expect(or).toContain("paid_at.gte.2026-02-28T21:00:00.000Z");
    expect(or).toContain("paid_at.lt.2026-03-31T21:00:00.000Z");
  });

  it("reads further pages when a page is full", async () => {
    getAdminAccess.mockResolvedValue("ok");
    const full = Array.from({ length: 1000 }, (_, i) => payment({ id: `a${i}` }));
    const { client } = fakeSupabase({ payments: [full, [payment({ id: "last" })]] });
    createClient.mockResolvedValue(client);
    const text = await (await GET(url(OK))).text();
    expect(text.trim().split("\r\n")).toHaveLength(1 + 1000 + 1);
    expect(text).toContain("last,");
  });

  it("answers 500 without leaking details when the database fails before streaming", async () => {
    getAdminAccess.mockResolvedValue("ok");
    createClient.mockResolvedValue(fakeSupabase({ paymentsError: true }).client);
    const res = await GET(url(OK));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("XX000");
  });
});

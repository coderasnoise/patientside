import { FX_CURRENCIES, parseTcmbXml, TCMB_URL } from "@/lib/fx/tcmb";
import { istanbulDateOf } from "@/lib/time/istanbul";

// Jobs run by the daily cron. They never throw and never return secrets or raw error text:
// failures are short fixed codes (details go to the server log, without data).

export type JobResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

// Structural type: the real client (src/lib/supabase/admin.ts) and the test fake both satisfy it.
export type CronAdminClient = {
  rpc(fn: string): PromiseLike<{ data: unknown; error: { code?: string } | null }>;
  from(table: string): {
    upsert(
      rows: unknown[],
      options: { onConflict: string; ignoreDuplicates: boolean },
    ): PromiseLike<{ error: { code?: string } | null }>;
  };
};

export async function runAbandonStalePayments(admin: () => CronAdminClient): Promise<JobResult<{ abandoned: number }>> {
  try {
    const { data, error } = await admin().rpc("abandon_stale_payments");
    if (error) {
      console.error("cron abandon-payments: rpc failed", error.code ?? "");
      return { ok: false, error: "rpc_failed" };
    }
    return { ok: true, abandoned: typeof data === "number" ? data : 0 };
  } catch {
    console.error("cron abandon-payments: unexpected failure");
    return { ok: false, error: "unexpected" };
  }
}

export const TCMB_TIMEOUT_MS = 10_000;

// Fetches today.xml and stores the GBP and EUR rates under the date written INSIDE the file (on weekends and
// holidays TCMB still serves the previous business day, so that day's row already exists and nothing changes).
// ignoreDuplicates: an existing row (a typed 'manual' rate, or the same day fetched earlier) is never overwritten.
export async function runFxRatesJob(
  admin: () => CronAdminClient,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<JobResult<{ rateDate: string; currencies: string[]; stale: boolean }>> {
  let xml: string;
  try {
    const res = await fetchImpl(TCMB_URL, {
      signal: AbortSignal.timeout(TCMB_TIMEOUT_MS),
      cache: "no-store",
      headers: { accept: "application/xml, text/xml" },
    });
    if (!res.ok) {
      console.error("cron fx-rates: tcmb answered", res.status);
      return { ok: false, error: "tcmb_http_error" };
    }
    xml = await res.text();
  } catch {
    console.error("cron fx-rates: tcmb unreachable or timed out");
    return { ok: false, error: "tcmb_unreachable" };
  }

  const parsed = parseTcmbXml(xml);
  if (!parsed.rateDate) return { ok: false, error: "tcmb_no_date" };
  const rows = FX_CURRENCIES.flatMap((currency) => {
    const rate = parsed.rates[currency];
    return rate === undefined
      ? []
      : [{ rate_date: parsed.rateDate, currency, try_per_unit: rate, source: "tcmb" }];
  });
  if (rows.length === 0) return { ok: false, error: "tcmb_no_rates" };

  try {
    const { error } = await admin()
      .from("fx_rates")
      .upsert(rows, { onConflict: "rate_date,currency", ignoreDuplicates: true });
    if (error) {
      console.error("cron fx-rates: upsert failed", error.code ?? "");
      return { ok: false, error: "db_failed" };
    }
  } catch {
    console.error("cron fx-rates: unexpected failure");
    return { ok: false, error: "unexpected" };
  }
  return {
    ok: true,
    rateDate: parsed.rateDate,
    currencies: rows.map((r) => r.currency),
    stale: parsed.rateDate !== istanbulDateOf(nowMs),
  };
}

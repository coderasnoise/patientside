import { FX_CURRENCIES, parseTcmbXml, TCMB_URL } from "@/lib/fx/tcmb";
import { istanbulDateOf } from "@/lib/time/istanbul";

// Jobs run by the daily cron. They never throw and never return secrets or raw error text:
// failures are short fixed codes (details go to the server log, without data).

export type JobResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

// Structural type: the real client (src/lib/supabase/admin.ts) and the test fake both satisfy it.
export type CronAdminClient = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string } | null }>;
  auth: {
    admin: {
      deleteUser(id: string): PromiseLike<{ error: { code?: string; status?: number } | null }>;
    };
  };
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

// Marks expired service periods (and the patients with no active period left) as completed. Runs before retention,
// which only looks at contacts without an 'active' period. Counts only.
export async function runCompletePeriods(
  admin: () => CronAdminClient,
): Promise<JobResult<{ periodsCompleted: number; contactsCompleted: number }>> {
  try {
    const { data, error } = await admin().rpc("complete_expired_periods");
    if (error) {
      console.error("cron complete-periods: rpc failed", error.code ?? "");
      return { ok: false, error: "rpc_failed" };
    }
    const d = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    return { ok: true, periodsCompleted: n(d.periods_completed), contactsCompleted: n(d.contacts_completed) };
  } catch {
    console.error("cron complete-periods: unexpected failure");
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

// ---------------------------------------------------------------------------------------------------------------
// Retention (task 4.10). DRY RUN unless apply is true (env RETENTION_APPLY === 'true', read by the route).
// The result carries COUNTS ONLY: no ids, no names, nothing personal, in the response or in the logs.

export type RetentionResult = JobResult<
  | { apply: false; staleLeads: number; endedPatients: number; staleUnpaidAccounts: number; pendingAuthDeletions: number }
  | {
      apply: true;
      deletedLeads: number;
      anonymizedPatients: number;
      skipped: number;
      staleUnpaidAccounts: number;
      authUsersDeleted: number;
      authUsersFailed: number;
    }
>;

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function isUserNotFound(e: { code?: string; status?: number }): boolean {
  return e.status === 404 || e.code === "user_not_found";
}

// Deletes auth users (idempotent: 'not found' counts as deleted) and confirms the deleted ones to the database
// so they leave the pending queue. Failures stay queued and are retried by the next run. Returns counts only.
export async function deleteAuthUsers(
  client: CronAdminClient,
  ids: string[],
): Promise<{ deleted: number; failed: number }> {
  const done: string[] = [];
  let failed = 0;
  for (const id of ids) {
    try {
      const { error } = await client.auth.admin.deleteUser(id);
      if (!error || isUserNotFound(error)) done.push(id);
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  if (done.length > 0) {
    const { error } = await client.rpc("confirm_auth_deletions", { p_user_ids: done });
    if (error) console.error("cron retention: confirm_auth_deletions failed", error.code ?? "");
  }
  return { deleted: done.length, failed };
}

export async function runRetention(admin: () => CronAdminClient, apply: boolean): Promise<RetentionResult> {
  try {
    const client = admin();
    const { data, error } = await client.rpc("run_retention", { p_apply: apply });
    if (error) {
      console.error("cron retention: rpc failed", error.code ?? "");
      return { ok: false, error: "rpc_failed" };
    }
    const d = obj(data);
    if (!apply) {
      return {
        ok: true,
        apply: false,
        staleLeads: num(obj(d.stale_leads).count),
        endedPatients: num(obj(d.ended_patients).count),
        staleUnpaidAccounts: num(d.stale_unpaid_accounts),
        pendingAuthDeletions: num(d.pending_auth_deletions),
      };
    }
    const ids = Array.isArray(d.auth_user_ids) ? d.auth_user_ids.filter((x): x is string => typeof x === "string") : [];
    const auth = await deleteAuthUsers(client, ids);
    if (auth.failed > 0) console.error("cron retention: auth deletions failed:", auth.failed);
    const result = {
      ok: true as const,
      apply: true as const,
      deletedLeads: num(d.deleted_leads),
      anonymizedPatients: num(d.anonymized_patients),
      skipped: num(d.skipped),
      staleUnpaidAccounts: num(d.stale_unpaid_accounts),
      authUsersDeleted: auth.deleted,
      authUsersFailed: auth.failed,
    };
    // Auth deletions that failed stay queued in the database and are retried tomorrow, but the run is reported failed.
    return auth.failed > 0 ? { ok: false, error: "auth_delete_failed" } : result;
  } catch {
    console.error("cron retention: unexpected failure");
    return { ok: false, error: "unexpected" };
  }
}

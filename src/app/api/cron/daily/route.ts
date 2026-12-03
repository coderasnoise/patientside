import { authorizeCron } from "@/lib/cron/auth";
import { runAbandonStalePayments, runFxRatesJob, type JobResult } from "@/lib/cron/jobs";
import { createAdminClient } from "@/lib/supabase/admin";

// ONE daily Vercel cron (vercel.json, 03:00 UTC; Hobby plans allow only a few daily crons). It runs, independently
// of each other, (1) abandon_stale_payments and (2) the TCMB FX rate fetch. A failure of one never stops the other.
// Auth: Authorization: Bearer <CRON_SECRET> (Vercel adds it automatically). The body only has job names and
// fixed result codes, never secrets. HTTP 500 when any job failed so the run shows as failed in Vercel.
async function guarded<T extends object>(job: () => Promise<JobResult<T>>): Promise<JobResult<T>> {
  try {
    return await job();
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function GET(request: Request) {
  const denied = authorizeCron(request);
  if (denied) return denied;

  const abandonPayments = await guarded(() => runAbandonStalePayments(createAdminClient));
  const fxRates = await guarded(() => runFxRatesJob(createAdminClient));

  const allOk = abandonPayments.ok && fxRates.ok;
  return Response.json({ ok: allOk, jobs: { abandonPayments, fxRates } }, { status: allOk ? 200 : 500 });
}

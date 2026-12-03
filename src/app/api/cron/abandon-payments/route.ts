import { authorizeCron } from "@/lib/cron/auth";
import { runAbandonStalePayments } from "@/lib/cron/jobs";
import { createAdminClient } from "@/lib/supabase/admin";

// Kept for backwards compatibility and manual runs. The daily Vercel cron now calls /api/cron/daily, which
// runs the same job (src/lib/cron/jobs.ts) next to the FX rate fetch.
export async function GET(request: Request) {
  const denied = authorizeCron(request);
  if (denied) return denied;
  const result = await runAbandonStalePayments(createAdminClient);
  if (!result.ok) return Response.json({ error: "failed" }, { status: 500 });
  return Response.json({ abandoned: result.abandoned });
}

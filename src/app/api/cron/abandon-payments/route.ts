import { createHash, timingSafeEqual } from "node:crypto";
import { getCronSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

// Hourly Vercel cron (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>"
// automatically when the CRON_SECRET env var is set on the project.

function bearerMatches(header: string | null, secret: string): boolean {
  const m = header?.match(/^Bearer (.+)$/);
  if (!m) return false;
  // Hash both sides so the comparison is constant-time regardless of length.
  const a = createHash("sha256").update(m[1]).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const secret = getCronSecret();
  if (!secret) return Response.json({ error: "cron not configured" }, { status: 503 });
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const { data, error } = await createAdminClient().rpc("abandon_stale_payments");
    if (error) {
      console.error("abandon-payments: rpc failed", error.code ?? "");
      return Response.json({ error: "failed" }, { status: 500 });
    }
    return Response.json({ abandoned: typeof data === "number" ? data : 0 });
  } catch {
    console.error("abandon-payments: unexpected failure");
    return Response.json({ error: "failed" }, { status: 500 });
  }
}

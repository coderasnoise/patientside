import { MissingEnvError, getSupabasePublicEnv } from "@/lib/env";

// Dev-only connectivity check. Never echoes key values.
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ ok: false, error: "not found" }, { status: 404 });
  }

  let env: { url: string; anonKey: string };
  try {
    env = getSupabasePublicEnv();
  } catch (e) {
    if (e instanceof MissingEnvError) {
      return Response.json({ ok: false, error: e.message }, { status: 500 });
    }
    throw e;
  }

  try {
    const res = await fetch(`${env.url.replace(/\/$/, "")}/rest/v1/`, {
      method: "GET",
      headers: { apikey: env.anonKey },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return Response.json({
      ok: true,
      supabase: res.status < 500 ? "reachable" : "unreachable",
    });
  } catch {
    return Response.json({ ok: true, supabase: "unreachable" });
  }
}

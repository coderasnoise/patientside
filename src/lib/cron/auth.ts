import { createHash, timingSafeEqual } from "node:crypto";
import { getCronSecret } from "@/lib/env";

// Vercel sends "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is set on the project.

export function bearerMatches(header: string | null, secret: string): boolean {
  const m = header?.match(/^Bearer (.+)$/);
  if (!m) return false;
  // Hash both sides so the comparison is constant-time regardless of length.
  const a = createHash("sha256").update(m[1]).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

// null when the request is authorized, otherwise the response to return (503 not configured, 401 wrong secret).
export function authorizeCron(request: Request): Response | null {
  const secret = getCronSecret();
  if (!secret) return Response.json({ error: "cron not configured" }, { status: 503 });
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

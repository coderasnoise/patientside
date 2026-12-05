// Security response headers (task 4.11), applied to every route from next.config.ts headers().
// Pure so it can be unit tested. next.config.ts imports it with a relative path.
//
// Deliberately NOT set: Cross-Origin-Opener-Policy, Cross-Origin-Embedder-Policy, Cross-Origin-Resource-Policy.
// iyzico sends the buyer back with a cross-site top-level POST to /api/payments/iyzico/callback and the buyer
// leaves for iyzico's page via a top-level redirect; COOP/COEP/CORP could sever or block that flow.
// Nothing here blocks incoming cross-site POSTs or outgoing top-level navigations.

export type HeaderEntry = { key: string; value: string };

// Origin (scheme + host + port) of the Supabase project, or null when the variable is missing or not an http(s) URL.
export function supabaseOrigin(url: string | undefined): string | null {
  if (!url || url.trim() === "") return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildCspReportOnly(options: { supabaseUrl?: string; dev?: boolean }): string {
  const supabase = supabaseOrigin(options.supabaseUrl);
  const extra = supabase ? ` ${supabase}` : "";
  // Realtime (panel WhatsApp inbox) talks to the same host over a WebSocket.
  const realtime = supabase ? ` ${supabase.replace(/^http/, "ws")}` : "";
  // Next.js emits inline bootstrap scripts and inline styles; without a per-request nonce that needs 'unsafe-inline'
  // (docs: "Without Nonces"). 'unsafe-eval' only in development (React debugging).
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${options.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // data: for the 2FA QR code (SVG data URI from Supabase), blob: for Next.
    `img-src 'self' data: blob:${extra}`,
    // WhatsApp voice notes and videos play from short signed Supabase Storage URLs.
    `media-src 'self' blob:${extra}`,
    "font-src 'self'",
    `connect-src 'self'${extra}${realtime}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join("; ");
}

export function buildSecurityHeaders(options: { supabaseUrl?: string; dev?: boolean } = {}): HeaderEntry[] {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "Content-Security-Policy-Report-Only", value: buildCspReportOnly(options) },
  ];
}

// Returns `next` only when it is a same-origin relative path; otherwise the
// fallback. Blocks absolute URLs, protocol-relative URLs ("//evil.com"),
// backslash tricks ("/\evil.com") and control characters.
export function safeNextPath(next: string | null | undefined, fallback = "/account"): string {
  if (typeof next !== "string" || next === "") return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  try {
    const base = "http://localhost";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
  } catch {
    return fallback;
  }
  return next;
}

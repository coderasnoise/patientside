import "server-only";

// Wall clock for server components. Kept in a function so render code stays free of direct Date.now()
// calls (react-hooks/purity); pages call it after reading request data, so it is never frozen at build time.
export function currentTimeMs(): number {
  return Date.now();
}

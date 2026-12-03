#!/usr/bin/env bash
# Usage: scripts/check-security-headers.sh [base-url]   (default http://localhost:3000)
# Run `pnpm build && pnpm start` first. Exits 1 when a header is missing or a forbidden one is present.
set -u
base="${1:-http://localhost:3000}"
fail=0
for path in / /login /panel/guvenlik; do
  headers="$(curl -sI "$base$path")" || { echo "cannot reach $base$path"; exit 1; }
  for h in x-content-type-options referrer-policy x-frame-options permissions-policy strict-transport-security content-security-policy-report-only; do
    echo "$headers" | grep -qi "^$h:" || { echo "MISSING $h on $path"; fail=1; }
  done
  for h in content-security-policy: cross-origin-opener-policy cross-origin-embedder-policy cross-origin-resource-policy; do
    echo "$headers" | grep -qi "^${h%:}:" && { echo "UNEXPECTED $h on $path"; fail=1; }
  done
done
[ "$fail" -eq 0 ] && echo "security headers OK on $base"
exit "$fail"

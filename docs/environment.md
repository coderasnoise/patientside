# Environment variables

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | anon / publishable key (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | admin key, bypasses RLS |

## Where the values come from

Supabase dashboard > Project Settings > API: copy the Project URL, the
anon (publishable) key, and the service role key.

## Local setup

Copy `.env.example` to `.env.local` and fill in the values. `.env.local` is
git-ignored. Restart `pnpm dev` after changing it.

## Vercel

Project Settings > Environment Variables: add all three variables for both
Production and Preview. Do NOT mark `SUPABASE_SERVICE_ROLE_KEY` as exposed to
the client and never give it a `NEXT_PUBLIC_` prefix. It is read only in
`src/lib/supabase/admin.ts`, which imports `server-only`.

## Rules

Secrets never go into code, tests, docs, or commits. Only `.env.example`
(with empty values) is committed.

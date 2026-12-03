-- One-time WhatsApp codes for phone verification (tasks 2.3 / 2.4).
-- Server only: RLS is enabled with NO policies and anon/authenticated have no
-- privileges, so only service_role (which bypasses RLS) can touch this table.
-- Only an HMAC of the code is stored, never the code itself.

create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index phone_verifications_user_created_idx
  on public.phone_verifications (user_id, created_at desc);

alter table public.phone_verifications enable row level security;

revoke all on table public.phone_verifications from anon, authenticated;
grant all on table public.phone_verifications to service_role;

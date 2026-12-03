-- Append-only audit of the checkout consent boxes. Written by server code with
-- the service role only; patients can read their own rows, staff can read all.
create type public.consent_kind as enum (
  'no_refund_immediate_start',
  'payment_followup',
  'service_messages'
);

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  kind public.consent_kind not null,
  granted boolean not null,
  text_version text not null,
  package_id uuid references public.packages (id),
  currency public.currency_code,
  created_at timestamptz not null default now()
);

create index consent_records_user_idx on public.consent_records (user_id, created_at desc);

alter table public.consent_records enable row level security;

revoke all on public.consent_records from anon, authenticated;
grant select on public.consent_records to authenticated;

create policy consent_records_select_own on public.consent_records
  for select to authenticated using (user_id = auth.uid());

create policy consent_records_select_staff on public.consent_records
  for select to authenticated using (public.is_staff());

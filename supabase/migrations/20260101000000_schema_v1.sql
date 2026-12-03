-- Schema v1: core tables, enums, helper functions, grants and RLS policies.
-- Targets Supabase (auth.users, auth.uid(), roles anon/authenticated/service_role).

-- ---------------------------------------------------------------- enums
create type public.contact_status as enum ('lead', 'patient', 'completed');
create type public.currency_code as enum ('GBP', 'EUR', 'TRY');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'abandoned', 'disputed');
create type public.period_status as enum ('active', 'completed');
create type public.staff_role as enum ('admin', 'employee');

-- ---------------------------------------------------------------- tables
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  phone_e164 text unique check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  phone_verified_at timestamptz,
  email text,
  full_name text,
  country text,
  status public.contact_status not null default 'lead',
  payment_followup_consent boolean not null default false,
  service_messages_consent boolean not null default false,
  consent_recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role public.staff_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  duration_days int not null check (duration_days > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.package_prices (
  package_id uuid not null references public.packages (id) on delete cascade,
  currency public.currency_code not null,
  amount_minor int not null check (amount_minor > 0),
  primary key (package_id, currency)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id),
  package_id uuid not null references public.packages (id),
  currency public.currency_code not null,
  amount_minor int not null check (amount_minor > 0),
  provider text not null default 'iyzico',
  provider_payment_id text unique, -- idempotency key for webhooks
  status public.payment_status not null default 'pending',
  paid_at timestamptz,
  disputed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.service_periods (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id),
  package_id uuid not null references public.packages (id),
  payment_id uuid unique references public.payments (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.period_status not null default 'active',
  sales_staff_id uuid references public.staff (user_id),
  advisor_staff_id uuid references public.staff (user_id),
  first_message_sent_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- Separate table so patient-facing queries can never expose lawyer cost.
create table public.lawyer_assignments (
  id uuid primary key default gen_random_uuid(),
  service_period_id uuid not null references public.service_periods (id),
  lawyer_name text not null,
  lawyer_contact text,
  assigned_at timestamptz not null default now(),
  cost_minor int not null default 0 check (cost_minor >= 0)
);

create index on public.payments (contact_id);
create index on public.service_periods (contact_id);
create index on public.lawyer_assignments (service_period_id);

-- ---------------------------------------------------------------- triggers
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger contacts_set_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- helpers
create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff s where s.user_id = auth.uid() and s.active
  );
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff s
    where s.user_id = auth.uid() and s.active and s.role = 'admin'
  );
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_staff(), public.is_admin() to authenticated;

-- Patients and staff share the `authenticated` role, so column grants alone
-- cannot separate them on contacts. This guard restricts non-staff callers
-- to the self-service columns (full_name, country, email).
create function public.contacts_guard_self_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not public.is_staff() then
    if (new.id, new.user_id, new.phone_e164, new.phone_verified_at, new.status,
        new.payment_followup_consent, new.service_messages_consent,
        new.consent_recorded_at, new.created_at)
       is distinct from
       (old.id, old.user_id, old.phone_e164, old.phone_verified_at, old.status,
        old.payment_followup_consent, old.service_messages_consent,
        old.consent_recorded_at, old.created_at) then
      raise exception 'patients may only update full_name, country and email'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger contacts_guard_self_update
  before update on public.contacts
  for each row execute function public.contacts_guard_self_update();

-- ---------------------------------------------------------------- grants
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- anon: active catalogue only (rows limited by policy)
grant select on public.packages, public.package_prices to anon;

grant select on public.packages, public.package_prices to authenticated;
grant insert, update, delete on public.packages, public.package_prices to authenticated; -- admin by policy

grant select, delete on public.contacts to authenticated;
grant insert on public.contacts to authenticated; -- staff by policy
grant update (user_id, phone_e164, phone_verified_at, email, full_name, country, status,
              payment_followup_consent, service_messages_consent, consent_recorded_at)
  on public.contacts to authenticated; -- patients narrowed by trigger + policy

grant select, insert, update, delete on public.staff to authenticated; -- admin/self by policy

grant select on public.payments to authenticated;
grant update (disputed) on public.payments to authenticated;

grant select, delete on public.service_periods to authenticated;
grant update (sales_staff_id, advisor_staff_id, first_message_sent_at)
  on public.service_periods to authenticated;

grant select, insert, update, delete on public.lawyer_assignments to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.contacts enable row level security;
alter table public.staff enable row level security;
alter table public.packages enable row level security;
alter table public.package_prices enable row level security;
alter table public.payments enable row level security;
alter table public.service_periods enable row level security;
alter table public.lawyer_assignments enable row level security;

-- contacts
create policy contacts_select_own on public.contacts
  for select to authenticated using (user_id = auth.uid());
create policy contacts_update_own on public.contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy contacts_select_staff on public.contacts
  for select to authenticated using (public.is_staff());
create policy contacts_insert_staff on public.contacts
  for insert to authenticated with check (public.is_staff());
create policy contacts_update_staff on public.contacts
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy contacts_delete_admin on public.contacts
  for delete to authenticated using (public.is_admin());

-- staff
create policy staff_select_own on public.staff
  for select to authenticated using (user_id = auth.uid());
create policy staff_select_admin on public.staff
  for select to authenticated using (public.is_admin());
create policy staff_insert_admin on public.staff
  for insert to authenticated with check (public.is_admin());
create policy staff_update_admin on public.staff
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- packages
create policy packages_select_active on public.packages
  for select to anon, authenticated using (active);
create policy packages_select_staff on public.packages
  for select to authenticated using (public.is_staff());
create policy packages_insert_admin on public.packages
  for insert to authenticated with check (public.is_admin());
create policy packages_update_admin on public.packages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy packages_delete_admin on public.packages
  for delete to authenticated using (public.is_admin());

-- package_prices
create policy package_prices_select_active on public.package_prices
  for select to anon, authenticated
  using (exists (select 1 from public.packages p where p.id = package_id and p.active));
create policy package_prices_select_staff on public.package_prices
  for select to authenticated using (public.is_staff());
create policy package_prices_insert_admin on public.package_prices
  for insert to authenticated with check (public.is_admin());
create policy package_prices_update_admin on public.package_prices
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy package_prices_delete_admin on public.package_prices
  for delete to authenticated using (public.is_admin());

-- payments (no client INSERT/DELETE: webhook uses service_role)
create policy payments_select_own on public.payments
  for select to authenticated
  using (exists (select 1 from public.contacts c where c.id = contact_id and c.user_id = auth.uid()));
create policy payments_select_staff on public.payments
  for select to authenticated using (public.is_staff());
create policy payments_update_staff on public.payments
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- service_periods (INSERT only via service_role)
create policy service_periods_select_own on public.service_periods
  for select to authenticated
  using (exists (select 1 from public.contacts c where c.id = contact_id and c.user_id = auth.uid()));
create policy service_periods_select_staff on public.service_periods
  for select to authenticated using (public.is_staff());
create policy service_periods_update_staff on public.service_periods
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy service_periods_delete_admin on public.service_periods
  for delete to authenticated using (public.is_admin());

-- lawyer_assignments (staff only; patients and anon have no policy and no grant)
create policy lawyer_assignments_select_staff on public.lawyer_assignments
  for select to authenticated using (public.is_staff());
create policy lawyer_assignments_insert_staff on public.lawyer_assignments
  for insert to authenticated with check (public.is_staff());
create policy lawyer_assignments_update_staff on public.lawyer_assignments
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy lawyer_assignments_delete_admin on public.lawyer_assignments
  for delete to authenticated using (public.is_admin());

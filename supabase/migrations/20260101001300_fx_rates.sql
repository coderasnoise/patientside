-- FX rates (task 4.7): TRY per 1 unit of GBP/EUR, used ONLY to show an ESTIMATED lira revenue in the admin
-- numbers screen. TRY itself is never stored (rate 1). The real settled lira amount will come from iyzico
-- later and is stored in payments.settled_try_minor (nothing writes it yet).
-- Rows come from the daily cron (service_role, source 'tcmb') or are typed by an admin (source 'manual').
create table public.fx_rates (
  rate_date date not null,
  currency public.currency_code not null,
  try_per_unit numeric(18, 6) not null check (try_per_unit > 0),
  source text not null default 'tcmb',
  primary key (rate_date, currency),
  check (currency <> 'TRY')
);

alter table public.fx_rates enable row level security;

revoke all on public.fx_rates from anon, authenticated;
grant select, insert, update on public.fx_rates to authenticated; -- admin only, by policy
grant select, insert, update on public.fx_rates to service_role;

create policy fx_rates_select_admin on public.fx_rates
  for select to authenticated using (public.is_admin());
-- Admins may type a rate by hand; such rows are always marked 'manual'.
create policy fx_rates_insert_admin on public.fx_rates
  for insert to authenticated with check (public.is_admin() and source = 'manual');
create policy fx_rates_update_admin on public.fx_rates
  for update to authenticated using (public.is_admin()) with check (public.is_admin() and source = 'manual');

-- Real settlement amount in kurus (filled from iyzico once the live merchant exists). Nullable; nothing writes it yet.
alter table public.payments add column settled_try_minor bigint;

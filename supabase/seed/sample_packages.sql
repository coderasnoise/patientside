-- SAMPLE DATA FOR LOCAL DEVELOPMENT AND TESTS ONLY.
--
-- The real package contents and prices are still undecided by the business.
-- Everything below is a clearly fake placeholder. This file is NOT a migration
-- and MUST NEVER be applied to production (or any hosted project with real users).
--
-- Idempotent: fixed ids, safe to run repeatedly.

insert into public.packages (id, name, description, duration_days, active) values
  ('a0000000-0000-0000-0000-000000000001', 'SAMPLE – Starter',
   'Placeholder description for the starter package.', 14, true),
  ('a0000000-0000-0000-0000-000000000002', 'SAMPLE – Standard',
   'Placeholder description for the standard package.', 30, true),
  ('a0000000-0000-0000-0000-000000000003', 'SAMPLE – With lawyer',
   'Placeholder description for the package with lawyer support.', 30, true)
on conflict (id) do update
  set name = excluded.name,
      description = excluded.description,
      duration_days = excluded.duration_days;

-- Placeholder prices in minor units (1111 = 11.11). Not real prices.
insert into public.package_prices (package_id, currency, amount_minor) values
  ('a0000000-0000-0000-0000-000000000001', 'GBP', 1111),
  ('a0000000-0000-0000-0000-000000000001', 'EUR', 1222),
  ('a0000000-0000-0000-0000-000000000001', 'TRY', 33333),
  ('a0000000-0000-0000-0000-000000000002', 'GBP', 2222),
  ('a0000000-0000-0000-0000-000000000002', 'EUR', 2444),
  ('a0000000-0000-0000-0000-000000000002', 'TRY', 66666),
  ('a0000000-0000-0000-0000-000000000003', 'GBP', 3333),
  ('a0000000-0000-0000-0000-000000000003', 'EUR', 3666),
  ('a0000000-0000-0000-0000-000000000003', 'TRY', 99999)
on conflict (package_id, currency) do update
  set amount_minor = excluded.amount_minor;

-- Admin numbers (task 4.7): monthly figures for /panel/rakamlar, aggregated in SQL.
-- SECURITY INVOKER (the caller's RLS applies) plus an explicit is_admin() check: anyone else gets NULL.
-- p_from inclusive, p_to exclusive (the app passes Istanbul month boundaries).
--
-- Revenue is an ESTIMATE: every succeeded, NOT disputed payment whose paid_at falls in the range is converted
-- with the latest fx_rates row on or before the payment's Istanbul calendar day (weekend/holiday fallback);
-- TRY payments count as they are. A payment without any usable rate has est = NULL: it is counted in
-- missing_rate_count and the overall revenue_try_minor becomes NULL instead of a wrong number.
-- Disputed payments (flag set or status 'disputed') are reported separately and never enter revenue.
create function public.admin_month_numbers(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    return null;
  end if;
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'invalid range' using errcode = '22023';
  end if;

  with pay as (
    select
      p.id,
      p.package_id,
      p.currency,
      p.amount_minor,
      (p.disputed or p.status = 'disputed') as is_disputed,
      case
        when p.currency = 'TRY' then p.amount_minor::bigint
        when fx.try_per_unit is not null then round(p.amount_minor * fx.try_per_unit)::bigint
        else null
      end as est
    from public.payments p
    left join lateral (
      select r.try_per_unit
      from public.fx_rates r
      where r.currency = p.currency
        and r.rate_date <= ((coalesce(p.paid_at, p.created_at)) at time zone 'Europe/Istanbul')::date
      order by r.rate_date desc
      limit 1
    ) fx on true
    where p.status in ('succeeded', 'disputed')
      and coalesce(p.paid_at, p.created_at) >= p_from
      and coalesce(p.paid_at, p.created_at) < p_to
  ),
  rev_cur as (
    select currency,
           count(*) as n,
           sum(amount_minor)::bigint as amount,
           coalesce(sum(est), 0)::bigint as est_sum,
           count(*) filter (where est is null) as missing
    from pay where not is_disputed group by currency
  ),
  dis_cur as (
    select currency, count(*) as n, sum(amount_minor)::bigint as amount
    from pay where is_disputed group by currency
  ),
  pkg as (
    select pk.id, pk.name,
           count(*) as n,
           coalesce(sum(pay.est), 0)::bigint as est_sum,
           count(*) filter (where pay.est is null) as missing
    from pay join public.packages pk on pk.id = pay.package_id
    where not pay.is_disputed
    group by pk.id, pk.name
  ),
  first_periods as (
    select contact_id, min(starts_at) as first_start
    from public.service_periods group by contact_id
  ),
  queue as (
    select count(*) as waiting,
           count(*) filter (where hours_elapsed >= 24) as overdue
    from public.first_message_queue()
  )
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'revenue_by_currency', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', currency, 'count', n, 'amount_minor', amount,
        'estimated_try_minor', case when missing = 0 then est_sum else null end,
        'missing_rate_count', missing) order by currency)
      from rev_cur), '[]'::jsonb),
    'missing_rate_currencies', coalesce((
      select jsonb_agg(currency order by currency) from rev_cur where missing > 0), '[]'::jsonb),
    'revenue_try_minor', case
      when exists (select 1 from rev_cur where missing > 0) then null
      else (select coalesce(sum(est_sum), 0)::bigint from rev_cur) end,
    'disputed_count', (select coalesce(sum(n), 0)::bigint from dis_cur),
    'disputed_by_currency', coalesce((
      select jsonb_agg(jsonb_build_object('currency', currency, 'count', n, 'amount_minor', amount) order by currency)
      from dis_cur), '[]'::jsonb),
    'lawyer_cost_try_minor', (
      select coalesce(sum(cost_minor), 0)::bigint from public.lawyer_assignments
      where assigned_at >= p_from and assigned_at < p_to),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'package_id', id, 'name', name, 'count', n,
        'estimated_try_minor', case when missing = 0 then est_sum else null end,
        'missing_rate_count', missing) order by n desc, name, id)
      from pkg), '[]'::jsonb),
    'new_patients', (
      select count(*) from first_periods where first_start >= p_from and first_start < p_to),
    'leads_created', (
      select count(*) from public.contacts where created_at >= p_from and created_at < p_to),
    'first_message_waiting', (select waiting from queue),
    'first_message_overdue', (select overdue from queue),
    'abandoned_payments', (
      select count(*) from public.payments
      where status = 'abandoned' and created_at >= p_from and created_at < p_to)
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_month_numbers(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_month_numbers(timestamptz, timestamptz) to authenticated;

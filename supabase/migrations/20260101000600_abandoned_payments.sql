-- Task 2.14: payments left 'pending' (buyer never came back / iyzico never confirmed) become 'abandoned'.
-- A late success can still settle an 'abandoned' payment (see settle_payment_success).

create function public.abandon_stale_payments(p_older_than interval default '2 hours')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_older_than is null or p_older_than < interval '0' then
    raise exception 'invalid interval' using errcode = '22023';
  end if;
  with moved as (
    update public.payments
       set status = 'abandoned', failure_reason = 'abandoned_timeout'
     where status = 'pending'
       and created_at < now() - p_older_than
    returning 1
  )
  select count(*) into v_count from moved;
  return v_count;
end;
$$;

revoke all on function public.abandon_stale_payments(interval) from public, anon, authenticated;
grant execute on function public.abandon_stale_payments(interval) to service_role;

-- Data for the future staff screen (Sprint 3). security_invoker: the CALLER's RLS applies, so staff
-- see every row and a patient only rows of their own payment/contact.
-- RULE: staff may only CONTACT a lead when payment_followup_consent is true.
-- left join packages: a patient cannot read inactive packages (RLS) and must not lose the row for it.
create view public.abandoned_payment_leads
with (security_invoker = true) as
select
  p.id as payment_id,
  p.created_at as payment_created_at,
  p.currency,
  p.amount_minor,
  p.failure_reason,
  p.package_id,
  k.name as package_name,
  c.id as contact_id,
  c.full_name,
  c.email,
  c.phone_e164,
  c.payment_followup_consent,
  c.created_at as contact_created_at
from public.payments p
join public.contacts c on c.id = p.contact_id
left join public.packages k on k.id = p.package_id
where p.status = 'abandoned';

revoke all on public.abandoned_payment_leads from public, anon, authenticated;
grant select on public.abandoned_payment_leads to authenticated;

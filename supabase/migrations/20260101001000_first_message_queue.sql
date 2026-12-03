-- First-message queue (task 3.9): ACTIVE service periods whose payment succeeded and whose first message
-- has not been sent yet, oldest payment first. The 24 h timer starts at payments.paid_at.
-- SECURITY INVOKER: RLS of the caller applies; the explicit is_staff() check makes sure a patient (who may
-- read their OWN contact/period rows) gets nothing. Names come from staff_directory() because the staff
-- table itself is only readable by admins.
create function public.first_message_queue()
returns table (
  service_period_id uuid,
  contact_id uuid,
  full_name text,
  phone_e164 text,
  package_name text,
  advisor_staff_id uuid,
  advisor_name text,
  paid_at timestamptz,
  hours_elapsed numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    sp.id,
    c.id,
    c.full_name,
    c.phone_e164,
    pk.name,
    sp.advisor_staff_id,
    d.full_name,
    pay.paid_at,
    round(extract(epoch from (now() - pay.paid_at)) / 3600.0, 2)
  from public.service_periods sp
  join public.payments pay on pay.id = sp.payment_id and pay.status = 'succeeded' and pay.paid_at is not null
  join public.contacts c on c.id = sp.contact_id
  join public.packages pk on pk.id = sp.package_id
  left join public.staff_directory() d on d.user_id = sp.advisor_staff_id
  where public.is_staff()
    and sp.status = 'active'
    and sp.first_message_sent_at is null
  order by pay.paid_at asc, sp.id;
$$;

revoke all on function public.first_message_queue() from public, anon;
grant execute on function public.first_message_queue() to authenticated;

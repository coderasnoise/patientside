-- Extra package / contiguous extension (task 3.11).
-- settle_payment_success is replaced; it is IDENTICAL to the version in 20260101000900 (advisor reuse,
-- idempotency, grants, return shape) except for two things, marked "task 3.11":
--  1. Period dates: starts_at = greatest(paid_at, max(ends_at) of the contact's ACTIVE periods), so an extra
--     package bought before the current one ends starts exactly when it ends; ends_at = starts_at + duration.
--  2. First-message flag: if the contact already received a first message in ANY earlier period, the new
--     period copies the earliest such first_message_sent_at, so a repeat patient is not queued again.
--     The 24 h timer for a first-time patient still runs from payments.paid_at (not starts_at).

create or replace function public.settle_payment_success(
  p_payment_id uuid,
  p_provider_payment_id text,
  p_paid_at timestamptz default clock_timestamp()
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments%rowtype;
  v_days int;
  v_period uuid;
  v_reason text;
  v_advisor uuid;
  v_start timestamptz;
  v_first_msg timestamptz;
begin
  if p_provider_payment_id is null or p_provider_payment_id = '' then
    raise exception 'provider payment id required' using errcode = '22023';
  end if;

  -- Serialises concurrent settlements of the same payment until commit.
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_pay.status = 'succeeded' then
    select id into v_period from public.service_periods where payment_id = v_pay.id;
    return jsonb_build_object('status', 'already_settled', 'service_period_id', v_period);
  end if;

  -- A late success webhook may legitimately settle a payment we marked failed/abandoned after a
  -- timeout. We never settle ones rejected for money or fraud reasons, nor disputed ones.
  if v_pay.status not in ('pending', 'failed', 'abandoned')
     or (v_pay.status = 'failed' and v_pay.failure_reason in ('amount_mismatch', 'fraud_rejected')) then
    return jsonb_build_object('status', 'not_settleable', 'payment_status', v_pay.status);
  end if;

  if exists (
    select 1 from public.payments
     where provider_payment_id = p_provider_payment_id and id <> v_pay.id
  ) then
    return jsonb_build_object('status', 'conflict');
  end if;

  select duration_days into v_days from public.packages where id = v_pay.package_id;

  begin
    update public.payments
       set status = 'succeeded',
           provider_payment_id = p_provider_payment_id,
           paid_at = p_paid_at,
           failure_reason = null
     where id = v_pay.id;
  exception when unique_violation then
    -- A concurrent settlement of ANOTHER payment took this provider_payment_id.
    return jsonb_build_object('status', 'conflict');
  end;

  -- Advisor (task 3.5): keep the advisor of an earlier ACTIVE period of this contact (extra package),
  -- as long as that advisor is still active staff; otherwise pick the least loaded one.
  select sp.advisor_staff_id into v_advisor
    from public.service_periods sp
    join public.staff s on s.user_id = sp.advisor_staff_id and s.active
   where sp.contact_id = v_pay.contact_id and sp.status = 'active' and sp.payment_id is distinct from v_pay.id
   order by sp.starts_at desc, sp.id desc
   limit 1;
  if v_advisor is null then
    v_advisor := public.pick_advisor();
  end if;

  -- Extension (task 3.11): an extra package bought while an ACTIVE period still runs starts when that
  -- period ends (contiguous access, no days lost); otherwise it starts at paid_at.
  select greatest(p_paid_at, max(sp.ends_at)) into v_start
    from public.service_periods sp
   where sp.contact_id = v_pay.contact_id and sp.status = 'active' and sp.payment_id is distinct from v_pay.id;
  v_start := coalesce(v_start, p_paid_at);

  -- Repeat patient (task 3.11): the 24 h first-message rule applies once per patient. If any earlier period
  -- of this contact already has a first message, the new period inherits the earliest such timestamp and
  -- stays out of first_message_queue(). The queue timer itself still uses payments.paid_at.
  select min(sp.first_message_sent_at) into v_first_msg
    from public.service_periods sp
   where sp.contact_id = v_pay.contact_id and sp.first_message_sent_at is not null and sp.payment_id is distinct from v_pay.id;

  insert into public.service_periods (contact_id, package_id, payment_id, starts_at, ends_at, status, advisor_staff_id, first_message_sent_at)
  values (v_pay.contact_id, v_pay.package_id, v_pay.id, v_start, v_start + make_interval(days => v_days), 'active', v_advisor, v_first_msg)
  on conflict (payment_id) do nothing;

  select id into v_period from public.service_periods where payment_id = v_pay.id;

  update public.contacts set status = 'patient' where id = v_pay.contact_id and status = 'lead';

  return jsonb_build_object('status', 'settled', 'service_period_id', v_period);
end;
$$;

revoke all on function public.settle_payment_success(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.settle_payment_success(uuid, text, timestamptz) to service_role;

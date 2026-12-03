-- Atomic payment settlement (tasks 2.9-2.11). ONE code path for the iyzico callback and webhook.
-- Both functions are SECURITY DEFINER and callable ONLY by service_role.

create function public.settle_payment_success(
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

  insert into public.service_periods (contact_id, package_id, payment_id, starts_at, ends_at, status)
  values (v_pay.contact_id, v_pay.package_id, v_pay.id, p_paid_at, p_paid_at + make_interval(days => v_days), 'active')
  on conflict (payment_id) do nothing;

  select id into v_period from public.service_periods where payment_id = v_pay.id;

  update public.contacts set status = 'patient' where id = v_pay.contact_id and status = 'lead';

  return jsonb_build_object('status', 'settled', 'service_period_id', v_period);
end;
$$;

create function public.fail_payment(p_payment_id uuid, p_reason text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments%rowtype;
begin
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_pay.status <> 'pending' then
    return jsonb_build_object('status', 'unchanged', 'payment_status', v_pay.status);
  end if;
  update public.payments set status = 'failed', failure_reason = p_reason where id = v_pay.id;
  return jsonb_build_object('status', 'failed');
end;
$$;

revoke all on function public.settle_payment_success(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.fail_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.settle_payment_success(uuid, text, timestamptz) to service_role;
grant execute on function public.fail_payment(uuid, text) to service_role;

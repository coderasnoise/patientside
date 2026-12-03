-- Automatic advisor assignment (task 3.5), atomic in the database.

-- Picks the advisor for a new service period: the ACTIVE employee with the fewest ACTIVE service periods
-- as advisor; tie-break: oldest most-recent assignment (never assigned first), then user_id. With no active
-- employee the same rule runs over active admins; with nobody active it returns null.
-- An advisory transaction lock serialises concurrent settlements: the second one waits until the first
-- commits, so it counts the first one's new period instead of picking from stale numbers.
create function public.pick_advisor() returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_pick uuid;
begin
  perform pg_advisory_xact_lock(hashtext('patientside_pick_advisor'));

  foreach v_role in array array['employee', 'admin']::public.staff_role[] loop
    select s.user_id into v_pick
      from public.staff s
     where s.active and s.role = v_role
     order by
       (select count(*) from public.service_periods sp
         where sp.advisor_staff_id = s.user_id and sp.status = 'active') asc,
       (select max(sp.created_at) from public.service_periods sp
         where sp.advisor_staff_id = s.user_id) asc nulls first,
       s.user_id asc
     limit 1;
    if v_pick is not null then
      return v_pick;
    end if;
  end loop;
  return null;
end;
$$;

revoke all on function public.pick_advisor() from public, anon, authenticated;
grant execute on function public.pick_advisor() to service_role;

-- settle_payment_success: identical to 20260101000500 except for the advisor lines marked "task 3.5".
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

  insert into public.service_periods (contact_id, package_id, payment_id, starts_at, ends_at, status, advisor_staff_id)
  values (v_pay.contact_id, v_pay.package_id, v_pay.id, p_paid_at, p_paid_at + make_interval(days => v_days), 'active', v_advisor)
  on conflict (payment_id) do nothing;

  select id into v_period from public.service_periods where payment_id = v_pay.id;

  update public.contacts set status = 'patient' where id = v_pay.contact_id and status = 'lead';

  return jsonb_build_object('status', 'settled', 'service_period_id', v_period);
end;
$$;

revoke all on function public.settle_payment_success(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.settle_payment_success(uuid, text, timestamptz) to service_role;

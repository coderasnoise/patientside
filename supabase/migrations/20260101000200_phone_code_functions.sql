-- Atomic send / verify for WhatsApp phone codes (task 2.4).
-- Both functions are SECURITY DEFINER and callable ONLY by service_role
-- (the Next.js server via the admin client). Codes are compared as HMAC hashes.

create function public.start_phone_code(
  p_user_id uuid,
  p_phone text,
  p_code_hash text,
  p_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_last timestamptz;
  v_count int;
  v_pivot timestamptz;
  v_wait numeric := 0;
  v_id uuid;
begin
  -- Serialises concurrent sends of the same user until commit.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select max(created_at) into v_last
    from public.phone_verifications where user_id = p_user_id;
  if v_last is not null then
    v_wait := greatest(v_wait, extract(epoch from (v_last + interval '60 seconds' - v_now)));
  end if;

  select count(*) into v_count
    from public.phone_verifications
   where user_id = p_user_id and created_at > v_now - interval '1 hour';
  if v_count >= 5 then
    -- Allowed again when the 5th newest send leaves the one-hour window.
    select created_at into v_pivot
      from public.phone_verifications
     where user_id = p_user_id and created_at > v_now - interval '1 hour'
     order by created_at desc
     offset 4 limit 1;
    v_wait := greatest(v_wait, extract(epoch from (v_pivot + interval '1 hour' - v_now)));
  end if;

  if v_wait > 0 then
    return jsonb_build_object('status', 'rate_limited', 'retry_after_seconds', ceil(v_wait)::int);
  end if;

  update public.phone_verifications
     set consumed_at = v_now
   where user_id = p_user_id and consumed_at is null;

  insert into public.phone_verifications (user_id, phone_e164, code_hash, expires_at, created_at)
  values (p_user_id, p_phone, p_code_hash, p_expires_at, v_now)
  returning id into v_id;

  return jsonb_build_object('status', 'sent', 'id', v_id);
end;
$$;

create function public.verify_phone_code(
  p_user_id uuid,
  p_phone text,
  p_code_hash text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.phone_verifications%rowtype;
  v_now timestamptz := clock_timestamp();
  v_other public.contacts%rowtype;
  v_own public.contacts%rowtype;
  v_email text;
begin
  select * into v_row
    from public.phone_verifications
   where user_id = p_user_id and phone_e164 = p_phone
   order by created_at desc
   limit 1
   for update;

  if not found or v_row.consumed_at is not null then
    return jsonb_build_object('status', 'no_code');
  end if;
  if v_row.expires_at <= v_now then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_row.attempts >= 5 then
    return jsonb_build_object('status', 'locked');
  end if;

  if v_row.code_hash <> p_code_hash then
    update public.phone_verifications set attempts = attempts + 1 where id = v_row.id;
    return jsonb_build_object('status', 'wrong', 'remaining_attempts', 5 - (v_row.attempts + 1));
  end if;

  -- Correct code. Check contact conflicts BEFORE consuming the code.
  select * into v_other from public.contacts where phone_e164 = p_phone for update;
  select * into v_own from public.contacts where user_id = p_user_id for update;
  select email into v_email from auth.users where id = p_user_id;

  if v_other.id is not null and v_other.user_id is not null and v_other.user_id <> p_user_id then
    return jsonb_build_object('status', 'phone_in_use');
  end if;
  -- A lead contact (no user) AND a separate contact already of this user would
  -- need a merge, which only staff can do.
  if v_other.id is not null and v_other.user_id is null and v_own.id is not null then
    return jsonb_build_object('status', 'phone_in_use');
  end if;

  update public.phone_verifications set consumed_at = v_now where id = v_row.id;

  if v_other.id is not null then
    update public.contacts
       set user_id = p_user_id,
           phone_verified_at = v_now,
           email = coalesce(email, v_email)
     where id = v_other.id;
  elsif v_own.id is not null then
    update public.contacts
       set phone_e164 = p_phone,
           phone_verified_at = v_now,
           email = coalesce(email, v_email)
     where id = v_own.id;
  else
    insert into public.contacts (user_id, phone_e164, email, phone_verified_at, status)
    values (p_user_id, p_phone, v_email, v_now, 'lead');
  end if;

  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function public.start_phone_code(uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.verify_phone_code(uuid, text, text) from public, anon, authenticated;
grant execute on function public.start_phone_code(uuid, text, text, timestamptz) to service_role;
grant execute on function public.verify_phone_code(uuid, text, text) to service_role;

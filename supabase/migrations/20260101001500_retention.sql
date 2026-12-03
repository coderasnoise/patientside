-- Task 4.10: data retention and anonymization.
--
-- Rules (approved design):
--   1. Patients who never bought: their data goes 90 days after their last message.
--   2. Patient data goes 12 months after the service ended. A person with a NEWER service period is not touched
--      at all (only people whose LATEST period ended more than 12 months ago qualify).
--   3. The patient may ask for deletion earlier (the app calls anonymize_contact directly).
--   4. PAYMENT RECORDS ARE KEPT (accounting): only personal identifiers are removed. payments, service_periods
--      and consent_records survive; consent_records keep contact_id (legal proof) but lose the auth user link.
--   5. Chat transcripts live in the WhatsApp provider (not built yet); see docs/after-company-setup.md.
--
-- Everything destructive is invoked ONLY through run_retention(p_apply), which defaults to a dry run.

-- ---------------------------------------------------------------- columns
-- last_message_at stays NULL until the WhatsApp inbound task (3.6) fills it; until then created_at is used.
alter table public.contacts
  add column last_message_at timestamptz,
  add column anonymized_at timestamptz;

-- phone_e164, email, full_name, country, phone_verified_at and user_id are already nullable on contacts.
-- phone_e164 stays UNIQUE: an anonymized row has NULL there, so the same number can register again.

-- consent_records are legal proof and must SURVIVE the deletion of the auth user. They used to cascade with
-- auth.users, so the link becomes nullable and 'set null' (contact_id stays and ties the proof to the anonymized row).
alter table public.consent_records alter column user_id drop not null;
alter table public.consent_records drop constraint consent_records_user_id_fkey;
alter table public.consent_records
  add constraint consent_records_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

-- Auth users whose contact has been anonymized but whose auth account still has to be deleted by the app
-- (auth users cannot be deleted from SQL). Rows are removed with confirm_auth_deletions once the app deleted them,
-- so a failed deletion is retried instead of leaving an orphan account that still holds the e-mail address.
create table public.auth_deletions_pending (
  user_id uuid primary key,
  queued_at timestamptz not null default now()
);
alter table public.auth_deletions_pending enable row level security;
revoke all on public.auth_deletions_pending from public, anon, authenticated;
grant all on public.auth_deletions_pending to service_role;

-- ---------------------------------------------------------------- anonymize_contact
-- Removes personal identifiers of ONE contact in a single transaction. Idempotent.
-- Deleted: full_name, e-mail, phone, country, consents, the auth link, lawyer_assignments (lawyer name/contact/
-- cost) of the contact's periods and phone_verifications of the former user.
-- NOTE: lawyer cost is deleted with the assignment, so lawyer cost totals of past months in the admin numbers
-- (admin_month_numbers) DROP by the anonymized patients' share. Nothing is copied beforehand (decision).
-- Kept: payments, service_periods, consent_records (contact_id intact, user_id set null).
-- Returns jsonb: {status: anonymized|already_anonymized|not_found|is_staff, former_user_id?}.
create function public.anonymize_contact(p_contact_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contact public.contacts%rowtype;
begin
  select * into v_contact from public.contacts where id = p_contact_id for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_contact.anonymized_at is not null then
    return jsonb_build_object('status', 'already_anonymized');
  end if;
  -- Staff must be removed by an admin, never through this path.
  if v_contact.user_id is not null
     and exists (select 1 from public.staff s where s.user_id = v_contact.user_id) then
    return jsonb_build_object('status', 'is_staff');
  end if;

  delete from public.lawyer_assignments
   where service_period_id in (select id from public.service_periods where contact_id = p_contact_id);

  if v_contact.user_id is not null then
    delete from public.phone_verifications where user_id = v_contact.user_id;
    update public.consent_records set user_id = null
     where user_id = v_contact.user_id and (contact_id is null or contact_id = p_contact_id);
    insert into public.auth_deletions_pending (user_id) values (v_contact.user_id)
      on conflict do nothing;
  end if;
  update public.consent_records set user_id = null where contact_id = p_contact_id;

  update public.contacts
     set full_name = null,
         email = null,
         phone_e164 = null,
         phone_verified_at = null,
         country = null,
         user_id = null,
         payment_followup_consent = false,
         service_messages_consent = false,
         consent_recorded_at = null,
         status = 'completed',
         anonymized_at = now()
   where id = p_contact_id;

  return jsonb_build_object('status', 'anonymized', 'former_user_id', v_contact.user_id);
end;
$$;

-- ---------------------------------------------------------------- confirm_auth_deletions
create function public.confirm_auth_deletions(p_user_ids uuid[])
returns integer
language sql
security definer
set search_path = ''
as $$
  with d as (
    delete from public.auth_deletions_pending where user_id = any(coalesce(p_user_ids, '{}'::uuid[]))
    returning 1
  )
  select count(*)::integer from d;
$$;

-- ---------------------------------------------------------------- retention_plan
-- Read only. Who WOULD be handled by run_retention(true).
--  stale_leads: lead, no auth user, no payments (any status), no service periods, last message (else created_at)
--    older than 90 days, not anonymized.
--  ended_patients: not anonymized, at least one service period, NO active period, and the LATEST period end over
--    ALL periods older than 12 months (so a newer period protects the person). A contact with a recent pending
--    payment (< 2 days) is skipped: the payment may be about to create a new period.
--  stale_unpaid_accounts: INFORMATION ONLY (count). Never deleted automatically; open decision (docs).
create function public.retention_plan()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with leads as (
    select c.id
      from public.contacts c
     where c.status = 'lead'
       and c.user_id is null
       and c.anonymized_at is null
       and not exists (select 1 from public.payments p where p.contact_id = c.id)
       and not exists (select 1 from public.service_periods sp where sp.contact_id = c.id)
       and coalesce(c.last_message_at, c.created_at) < now() - interval '90 days'
  ),
  ended as (
    select c.id
      from public.contacts c
     where c.anonymized_at is null
       and exists (select 1 from public.service_periods sp where sp.contact_id = c.id)
       and not exists (select 1 from public.service_periods sp where sp.contact_id = c.id and sp.status = 'active')
       and (select max(sp.ends_at) from public.service_periods sp where sp.contact_id = c.id)
           < now() - interval '12 months'
       and not exists (
         select 1 from public.payments p
          where p.contact_id = c.id and p.status = 'pending' and p.created_at > now() - interval '2 days')
  ),
  unpaid as (
    select count(*) as n
      from public.contacts c
     where c.user_id is not null
       and c.anonymized_at is null
       and c.created_at < now() - interval '90 days'
       and not exists (select 1 from public.payments p where p.contact_id = c.id)
  )
  select jsonb_build_object(
    'stale_leads', jsonb_build_object(
      'count', (select count(*) from leads),
      'ids', coalesce((select jsonb_agg(id order by id) from leads), '[]'::jsonb)),
    'ended_patients', jsonb_build_object(
      'count', (select count(*) from ended),
      'ids', coalesce((select jsonb_agg(id order by id) from ended), '[]'::jsonb)),
    'stale_unpaid_accounts', (select n from unpaid)
  );
$$;

-- ---------------------------------------------------------------- run_retention
-- p_apply = false (DEFAULT): returns the plan (counts + ids) and changes NOTHING.
-- p_apply = true: stale leads are hard-deleted, ended patients go through anonymize_contact. Returns counts and
-- the auth user ids the app must delete (all rows of auth_deletions_pending, including earlier failures); the app
-- confirms each deletion with confirm_auth_deletions.
create function public.run_retention(p_apply boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan jsonb;
  v_ids uuid[];
  v_deleted integer := 0;
  v_anonymized integer := 0;
  v_skipped integer := 0;
  v_id uuid;
  v_res jsonb;
begin
  -- One run at a time (the daily cron and a manual call must not interleave).
  perform pg_advisory_xact_lock(hashtext('patientside_run_retention'));
  v_plan := public.retention_plan();

  if p_apply is not true then
    return jsonb_build_object(
      'applied', false,
      'stale_leads', v_plan->'stale_leads',
      'ended_patients', v_plan->'ended_patients',
      'stale_unpaid_accounts', v_plan->'stale_unpaid_accounts',
      'pending_auth_deletions', (select count(*) from public.auth_deletions_pending));
  end if;

  -- Stale leads: hard delete. The conditions are re-checked in the DELETE itself.
  select coalesce(array_agg(x::uuid), '{}') into v_ids
    from jsonb_array_elements_text(v_plan->'stale_leads'->'ids') x;
  with d as (
    delete from public.contacts c
     where c.id = any(v_ids)
       and c.status = 'lead' and c.user_id is null and c.anonymized_at is null
       and not exists (select 1 from public.payments p where p.contact_id = c.id)
       and not exists (select 1 from public.service_periods sp where sp.contact_id = c.id)
    returning 1
  )
  select count(*) into v_deleted from d;

  -- Ended patients: anonymize, one by one.
  select coalesce(array_agg(x::uuid), '{}') into v_ids
    from jsonb_array_elements_text(v_plan->'ended_patients'->'ids') x;
  foreach v_id in array v_ids loop
    v_res := public.anonymize_contact(v_id);
    if v_res->>'status' = 'anonymized' then
      v_anonymized := v_anonymized + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'applied', true,
    'deleted_leads', v_deleted,
    'anonymized_patients', v_anonymized,
    'skipped', v_skipped,
    'stale_unpaid_accounts', v_plan->'stale_unpaid_accounts',
    'auth_user_ids', coalesce((select jsonb_agg(user_id order by queued_at, user_id) from public.auth_deletions_pending), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------- privileges
revoke all on function public.anonymize_contact(uuid) from public, anon, authenticated;
revoke all on function public.confirm_auth_deletions(uuid[]) from public, anon, authenticated;
revoke all on function public.retention_plan() from public, anon, authenticated;
revoke all on function public.run_retention(boolean) from public, anon, authenticated;
grant execute on function public.anonymize_contact(uuid) to service_role;
grant execute on function public.confirm_auth_deletions(uuid[]) to service_role;
grant execute on function public.retention_plan() to service_role;
grant execute on function public.run_retention(boolean) to service_role;

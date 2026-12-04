-- Task 3.13: lawyer summary (avukat özeti).
--
-- AI writes a draft from a chat transcript pasted by staff; staff corrects it and approves it. Only an approved
-- summary can be sent to the lawyer (sending is not built yet: no e-mail service). The pasted transcript itself is
-- NOT stored; only the AI draft (for comparison) and the staff-edited text.
--
-- Rules enforced here:
--   * staff only (patients and anon have no policy and no grant);
--   * staff may change only `body` and `status` (column grants); who approved and when is set by the trigger;
--   * any change to `body` sets the summary back to 'draft', so an approved text is always the text that was approved;
--   * `sent_at`/`sent_to` can only be written by service_role and only on an approved summary;
--   * when a contact is anonymized (task 4.10) the summaries of its periods are deleted with it.

create table public.lawyer_summaries (
  id uuid primary key default gen_random_uuid(),
  service_period_id uuid not null references public.service_periods (id) on delete cascade,
  ai_draft text not null check (char_length(ai_draft) between 1 and 20000),
  body text not null check (char_length(body) between 1 and 20000),
  status text not null default 'draft' check (status in ('draft', 'approved')),
  model text,
  created_by uuid references public.staff (user_id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_by uuid references public.staff (user_id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  sent_to text,
  check ((status = 'approved') = (approved_at is not null)),
  check (sent_at is null or status = 'approved'),
  check ((sent_at is null) = (sent_to is null))
);

create index on public.lawyer_summaries (service_period_id, created_at desc);

-- ---------------------------------------------------------------- trigger
create function public.lawyer_summaries_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- A new summary always starts as an unapproved, unsent draft, whoever inserts it.
    new.status := 'draft';
    new.approved_by := null;
    new.approved_at := null;
    new.sent_at := null;
    new.sent_to := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if new.id is distinct from old.id
     or new.service_period_id is distinct from old.service_period_id
     or new.ai_draft is distinct from old.ai_draft
     or new.created_at is distinct from old.created_at then
    raise exception 'lawyer summary identity columns are read only' using errcode = '42501';
  end if;

  if old.sent_at is not null and (new.body is distinct from old.body or new.status is distinct from old.status) then
    raise exception 'a sent lawyer summary cannot be changed' using errcode = '42501';
  end if;

  if new.body is distinct from old.body then
    -- Edited text needs a fresh approval.
    new.status := 'draft';
  end if;

  if new.status = 'approved' and old.status = 'draft' then
    new.approved_by := auth.uid();
    new.approved_at := now();
  elsif new.status = 'draft' then
    new.approved_by := null;
    new.approved_at := null;
  else
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger lawyer_summaries_guard
  before insert or update on public.lawyer_summaries
  for each row execute function public.lawyer_summaries_guard();

-- Delete the summaries (they hold health and personal details) when the contact is anonymized.
create function public.lawyer_summaries_on_anonymize() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lawyer_summaries
   where service_period_id in (select id from public.service_periods where contact_id = new.id);
  return new;
end $$;

revoke execute on function public.lawyer_summaries_on_anonymize() from public, anon, authenticated;

create trigger contacts_anonymize_lawyer_summaries
  after update of anonymized_at on public.contacts
  for each row
  when (old.anonymized_at is null and new.anonymized_at is not null)
  execute function public.lawyer_summaries_on_anonymize();

-- ---------------------------------------------------------------- grants and RLS
grant select on public.lawyer_summaries to authenticated;
grant insert (service_period_id, ai_draft, body, model) on public.lawyer_summaries to authenticated;
grant update (body, status) on public.lawyer_summaries to authenticated;
grant delete on public.lawyer_summaries to authenticated; -- admin by policy

alter table public.lawyer_summaries enable row level security;

create policy lawyer_summaries_select_staff on public.lawyer_summaries
  for select to authenticated using (public.is_staff());
create policy lawyer_summaries_insert_staff on public.lawyer_summaries
  for insert to authenticated with check (public.is_staff() and created_by = auth.uid());
create policy lawyer_summaries_update_staff on public.lawyer_summaries
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy lawyer_summaries_delete_admin on public.lawyer_summaries
  for delete to authenticated using (public.is_admin());

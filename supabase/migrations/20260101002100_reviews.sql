-- Patient reviews (after the service): a star rating and a short text, shown on the public site only after an
-- admin approved it.
--   * a patient writes ONE review per service period, and only once that period has ended
--     (ends_at in the past or status 'completed'); the patient sees their own reviews and their status
--   * active admins read everything and are the only ones who approve, reject or delete
--   * anon and everyone else read approved reviews ONLY through public_reviews(), which returns the rating, the
--     text, the shortened name ("Ayşe K.") and the approval date: never the contact, the full name or the phone
-- The shortened name is computed here from contacts.full_name when the review is written, so the browser can
-- never choose it. Anonymizing a contact (account deletion, retention) deletes their reviews.

create type public.review_status as enum ('pending', 'approved', 'rejected');

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  service_period_id uuid not null unique references public.service_periods (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(btrim(body)) between 1 and 600),
  display_name text check (display_name is null or length(display_name) between 1 and 60),
  status public.review_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null
);

create index reviews_contact_idx on public.reviews (contact_id);
create index reviews_status_reviewed_idx on public.reviews (status, reviewed_at desc);

-- "ayşe kaya" -> "Ayşe K.", "Ayşe Nur Kaya" -> "Ayşe K.", "Ayşe" -> "Ayşe", null/blank -> null.
-- Parts are split on whitespace (including no-break spaces), punctuation such as , . ; / _ and digits, so a name
-- typed as "Ayşe.Kaya" or "Kaya,Ayşe" can never come out whole. Hyphens and apostrophes stay inside a part
-- ("Mary-Jane O'Brien" -> "Mary-Jane O."). The admin sees the resulting name before approving.
-- Only the first letter of each part is upper-cased, with an explicit map so the result does not depend on the
-- database locale. The site is in English for people abroad, so 'i' becomes 'I' (not the Turkish 'İ').
create function public.review_display_name(p_full_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_parts text[];
  v_first text;
  v_last text;
  lower_chars constant text := 'abcçdefgğhıijklmnoöpqrsştuüvwxyzâîûáàäåãéèêëíìïóòôõúùñ';
  upper_chars constant text := 'ABCÇDEFGĞHIIJKLMNOÖPQRSŞTUÜVWXYZÂÎÛÁÀÄÅÃÉÈÊËÍÌÏÓÒÔÕÚÙÑ';
  sep constant text := '[\s,;:./\\|()\[\]{}"_+*&@#0-9\u00a0\u2007\u202f]+';
  v_clean text;
begin
  v_clean := regexp_replace(coalesce(p_full_name, ''), '^' || sep || '|' || sep || '$', '', 'g');
  v_parts := regexp_split_to_array(v_clean, sep);
  if v_parts is null or v_parts[1] = '' then
    return null;
  end if;
  v_first := left(v_parts[1], 40);
  v_first := translate(left(v_first, 1), lower_chars, upper_chars) || substr(v_first, 2);
  if array_length(v_parts, 1) = 1 then
    return v_first;
  end if;
  v_last := translate(left(v_parts[array_length(v_parts, 1)], 1), lower_chars, upper_chars);
  return v_first || ' ' || v_last || '.';
end $$;

-- BEFORE INSERT: the server decides everything but the period, the rating and the text.
create function public.reviews_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_contact_id uuid;
  v_full_name text;
begin
  select sp.contact_id into v_contact_id from public.service_periods sp where sp.id = new.service_period_id;
  if v_contact_id is null then
    raise exception 'unknown service period' using errcode = '23503';
  end if;
  select c.full_name into v_full_name from public.contacts c where c.id = v_contact_id;

  new.contact_id := v_contact_id;
  new.display_name := public.review_display_name(v_full_name);
  new.body := btrim(new.body);
  if current_user <> 'service_role' then
    new.status := 'pending';
    new.created_at := now();
    new.reviewed_at := null;
    new.reviewed_by := null;
  end if;
  return new;
end $$;

create trigger reviews_before_insert
  before insert on public.reviews
  for each row execute function public.reviews_before_insert();

-- BEFORE UPDATE: records who moderated and when. Only the status may change (column grant), but keep the
-- contact, period and name fixed for everyone, the service role included.
create function public.reviews_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.contact_id := old.contact_id;
  new.service_period_id := old.service_period_id;
  new.display_name := old.display_name;
  new.created_at := old.created_at;
  if new.status is distinct from old.status then
    new.reviewed_at := now();
    new.reviewed_by := auth.uid();
  end if;
  return new;
end $$;

create trigger reviews_before_update
  before update on public.reviews
  for each row execute function public.reviews_before_update();

-- Anonymizing a contact (anonymize_contact sets anonymized_at) deletes their reviews: the shortened name and the
-- text could still point to the person.
create function public.reviews_delete_on_anonymize() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reviews r where r.contact_id = new.id;
  return null;
end $$;

create trigger contacts_delete_reviews_on_anonymize
  after update of anonymized_at on public.contacts
  for each row when (new.anonymized_at is not null and old.anonymized_at is null)
  execute function public.reviews_delete_on_anonymize();

-- Approved reviews for the public site, newest approval first. The only way anon reads reviews.
create function public.public_reviews(p_limit int default 12)
returns table (id uuid, rating smallint, body text, display_name text, approved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.rating, r.body, r.display_name, r.reviewed_at
  from public.reviews r
  join public.contacts c on c.id = r.contact_id
  where r.status = 'approved' and c.anonymized_at is null
  order by r.reviewed_at desc nulls last, r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
$$;

revoke all on function public.review_display_name(text) from public, anon, authenticated;
revoke all on function public.reviews_before_insert() from public, anon, authenticated;
revoke all on function public.reviews_before_update() from public, anon, authenticated;
revoke all on function public.reviews_delete_on_anonymize() from public, anon, authenticated;
revoke all on function public.public_reviews(int) from public;
grant execute on function public.public_reviews(int) to anon, authenticated, service_role;

alter table public.reviews enable row level security;

revoke all on public.reviews from public, anon, authenticated;
grant select on public.reviews to authenticated;                                 -- rows limited by policy
grant insert (service_period_id, rating, body) on public.reviews to authenticated; -- the trigger fills the rest
grant update (status) on public.reviews to authenticated;                         -- admins, by policy
grant delete on public.reviews to authenticated;                                  -- admins, by policy

create policy reviews_select_own on public.reviews
  for select to authenticated
  using (exists (select 1 from public.contacts c where c.id = contact_id and c.user_id = auth.uid()));
create policy reviews_select_admin on public.reviews
  for select to authenticated using (public.is_admin());

-- Checked after the BEFORE INSERT trigger, so contact_id is the period's real owner.
create policy reviews_insert_own_ended on public.reviews
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.service_periods sp
      join public.contacts c on c.id = sp.contact_id
      where sp.id = service_period_id
        and c.id = contact_id
        and c.user_id = auth.uid()
        and c.anonymized_at is null
        and (sp.status = 'completed' or sp.ends_at <= now())
    )
  );

create policy reviews_update_admin on public.reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy reviews_delete_admin on public.reviews
  for delete to authenticated using (public.is_admin());

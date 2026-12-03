-- Patient list search (task 3.3).
-- Both functions run with the caller's rights where possible, so RLS keeps applying.

-- Staff names for the panel. `public.staff` is only readable by admins (and each user for their own
-- row), so an employee could not show an advisor's name. This returns id, name, role and active
-- flag (nothing else) and only to active staff; everyone else gets zero rows.
create function public.staff_directory()
returns table (user_id uuid, full_name text, role public.staff_role, active boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, s.full_name, s.role, s.active
    from public.staff s
   where public.is_staff();
$$;

-- Search the contacts. SECURITY INVOKER: contacts/service_periods RLS applies to the caller, and the
-- explicit is_staff() check makes sure a patient (who may read their OWN contact row) gets nothing.
-- Matching never builds SQL text and never uses LIKE, so '%', '_', quotes and ';' are plain characters:
--   * name / e-mail: case-insensitive substring (strpos)
--   * phone: only when the query holds >= 3 digits; the digits of the query must appear in the digits
--     of phone_e164 (so the last digits of a number find the patient)
create function public.search_contacts(
  p_query text default null,
  p_status public.contact_status default null,
  p_limit int default 25,
  p_offset int default 0
)
returns table (
  id uuid,
  full_name text,
  email text,
  phone_e164 text,
  country text,
  status public.contact_status,
  advisor_name text,
  active_until timestamptz,
  created_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select
      lower(btrim(coalesce(p_query, ''))) as needle,
      regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g') as digits
  ),
  base as (
    select
      c.id, c.full_name, c.email, c.phone_e164, c.country, c.status, c.created_at,
      lp.advisor_staff_id,
      lp.starts_at as last_start,
      (select max(sp.ends_at) from public.service_periods sp
        where sp.contact_id = c.id and sp.status = 'active') as active_until
    from public.contacts c
    cross join q
    left join lateral (
      select sp.advisor_staff_id, sp.starts_at
        from public.service_periods sp
       where sp.contact_id = c.id
       order by sp.starts_at desc, sp.id desc
       limit 1
    ) lp on true
    where public.is_staff()
      and (p_status is null or c.status = p_status)
      and (
        q.needle = ''
        or strpos(lower(coalesce(c.full_name, '')), q.needle) > 0
        or strpos(lower(coalesce(c.email, '')), q.needle) > 0
        or (
          length(q.digits) >= 3
          and strpos(regexp_replace(coalesce(c.phone_e164, ''), '[^0-9]', '', 'g'), q.digits) > 0
        )
      )
  )
  select
    b.id, b.full_name, b.email, b.phone_e164, b.country, b.status,
    d.full_name as advisor_name,
    b.active_until,
    b.created_at,
    count(*) over () as total_count
  from base b
  left join public.staff_directory() d on d.user_id = b.advisor_staff_id
  order by greatest(b.last_start, b.created_at) desc, b.id
  limit greatest(least(coalesce(p_limit, 25), 100), 1)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.staff_directory() from public, anon;
revoke all on function public.search_contacts(text, public.contact_status, int, int) from public, anon;
grant execute on function public.staff_directory() to authenticated;
grant execute on function public.search_contacts(text, public.contact_status, int, int) to authenticated;

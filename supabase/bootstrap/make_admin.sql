-- ONE-TIME helper (NOT a migration): makes an existing auth user the first admin.
-- Run by the project owner in the Supabase SQL editor (no psql variables there).
--
-- Steps:
--   1. The person must already have an account (sign up on the site, confirm the e-mail).
--   2. Edit the two values marked EDIT ME below.
--   3. Run the whole block. It is idempotent: running it again just keeps the user an active admin.
--
-- Raises an exception if no auth user has that e-mail.

do $$
declare
  v_email     text := 'EDIT ME: e-mail of the account';   -- EDIT ME (1/2)
  v_full_name text := 'EDIT ME: full name';                -- EDIT ME (2/2)
  v_user_id   uuid;
begin
  select id into v_user_id from auth.users where lower(email) = lower(trim(v_email));
  if v_user_id is null then
    raise exception 'No auth user with e-mail %. Sign up and confirm the e-mail first.', v_email;
  end if;

  insert into public.staff (user_id, full_name, role, active)
  values (v_user_id, v_full_name, 'admin', true)
  on conflict (user_id) do update
    set role = 'admin', active = true, full_name = coalesce(public.staff.full_name, excluded.full_name);

  raise notice 'User % is now an active admin.', v_user_id;
end $$;

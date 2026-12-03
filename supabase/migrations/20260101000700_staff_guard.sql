-- Lockout protection for public.staff.
--  1. The last ACTIVE admin can never be demoted, deactivated or deleted (applies to everyone,
--     including service_role and the SQL editor): the panel would be unreachable.
--  2. An admin cannot demote or deactivate THEMSELVES (auth.uid() = user_id). service_role
--     (server code with the service key) and plain SQL sessions (auth.uid() is null) are exempt.
-- The guard is a trigger, not a policy, so it also covers the service-role key.

create function public.guard_staff_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'staff.user_id cannot be changed' using errcode = '23514';
  end if;

  -- Rule 2: no self-demotion / self-deactivation (not for service_role).
  if tg_op = 'UPDATE'
     and current_user <> 'service_role'
     and auth.uid() is not null
     and auth.uid() = old.user_id
     and (new.role is distinct from old.role or (old.active and not new.active)) then
    raise exception 'admins cannot change their own role or deactivate themselves'
      using errcode = '23514', hint = 'own_role_change';
  end if;

  -- Rule 1: never leave zero active admins.
  if old.role = 'admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.active) then
    -- Serialize concurrent demotions so two admins cannot remove each other at once.
    perform pg_advisory_xact_lock(hashtext('patientside_staff_admin_guard'));
    if not exists (
      select 1 from public.staff s
      where s.user_id <> old.user_id and s.role = 'admin' and s.active
    ) then
      raise exception 'cannot remove the last active admin'
        using errcode = '23514', hint = 'last_active_admin';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function public.guard_staff_change() from public, anon, authenticated;

create trigger staff_guard
  before update or delete on public.staff
  for each row execute function public.guard_staff_change();

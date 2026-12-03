-- Admin-editable page texts (task 4.6). Public pages show published rows only.

create table public.site_pages (
  slug text primary key
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 64),
  title text not null,
  body text not null default '',
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create trigger site_pages_set_updated_at
  before update on public.site_pages
  for each row execute function public.set_updated_at();

alter table public.site_pages enable row level security;

revoke all on public.site_pages from anon, authenticated;
grant select on public.site_pages to anon, authenticated; -- rows limited by policy
grant insert, update, delete on public.site_pages to authenticated; -- admin by policy

-- anon and patients: published pages only
create policy site_pages_select_published on public.site_pages
  for select to anon, authenticated using (published);
-- staff (employee and admin, active): everything, including drafts
create policy site_pages_select_staff on public.site_pages
  for select to authenticated using (public.is_staff());
create policy site_pages_insert_admin on public.site_pages
  for insert to authenticated with check (public.is_admin());
create policy site_pages_update_admin on public.site_pages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy site_pages_delete_admin on public.site_pages
  for delete to authenticated using (public.is_admin());

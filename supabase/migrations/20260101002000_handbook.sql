-- Staff handbook (task B.2): a knowledge base inside the panel. Admins write, every active staff member reads.
-- Nothing here is public: anon and patients have no access at all.
--   * employees (active): published articles only
--   * admins (active): everything, drafts included; only they insert, update and delete
-- Search runs in the app over the articles the caller may read (a few dozen rows), so it needs no function here.

create table public.handbook_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title text not null check (length(btrim(title)) between 1 and 200),
  category text not null default 'Genel' check (length(btrim(category)) between 1 and 60),
  summary text not null default '' check (length(summary) <= 300),
  body text not null default '' check (length(body) <= 50000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create index handbook_articles_category_title_idx on public.handbook_articles (category, title);

create trigger handbook_articles_set_updated_at
  before update on public.handbook_articles
  for each row execute function public.set_updated_at();

alter table public.handbook_articles enable row level security;

revoke all on public.handbook_articles from public, anon, authenticated;
grant select, insert, update, delete on public.handbook_articles to authenticated; -- rows limited by policy

create policy handbook_select_staff on public.handbook_articles
  for select to authenticated using (public.is_admin() or (published and public.is_staff()));
create policy handbook_insert_admin on public.handbook_articles
  for insert to authenticated with check (public.is_admin());
create policy handbook_update_admin on public.handbook_articles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy handbook_delete_admin on public.handbook_articles
  for delete to authenticated using (public.is_admin());

-- WhatsApp inbox, first slice (plan: "WhatsApp servisi: teknik plan").
--
-- Our own gateway (services/wa-gateway, a VPS outside Vercel) links each WhatsApp number as a linked device and
-- writes every message here. The panel reads with RLS and Realtime; the advisor's phone keeps working as usual.
--
-- Who may do what:
--   * gateway: service_role only (bypasses RLS). It is the only writer of messages and number state.
--   * admins: see every number and chat, add numbers, ask the gateway to connect/disconnect, see the QR code.
--   * employees: see the chats on their own number, on the general number (is_default) and of the patients they
--     advise; reply to those chats. They never see QR codes or session keys.
--   * patients and anon: nothing at all.
-- Panel writes go only through SECURITY DEFINER functions (wa_enqueue_message, wa_mark_chat_read, admin functions).
--
-- Matching a chat to a contact (never a guess): this slice matches only an exact, VERIFIED phone number of a contact
-- that is not anonymized. Everything else stays unmatched ("Eşleşmemiş"). Codes from the site button come next.
--
-- Retention: anonymize_contact / run_retention do not touch these tables yet (phase 5 of the plan).

-- ---------------------------------------------------------------- enums
create type public.wa_number_status as enum ('disconnected', 'connecting', 'qr_pending', 'connected', 'logged_out', 'banned');
create type public.wa_direction as enum ('in', 'out');
-- patient: written by the other side; phone: written on our phone (synced to the linked device); panel: written here.
create type public.wa_source as enum ('patient', 'phone', 'panel');
create type public.wa_message_status as enum ('received', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed');
create type public.wa_match_method as enum ('code', 'verified_phone', 'manual');

-- ---------------------------------------------------------------- tables
create table public.wa_numbers (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(btrim(label)) between 1 and 80),
  -- Filled by the gateway once linked (the number WhatsApp reports), so a typo in the panel can never route chats.
  phone_e164 text unique check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  owner_staff_id uuid references public.staff (user_id) on delete set null,
  is_default boolean not null default false,
  provider text not null default 'baileys' check (provider in ('baileys', 'cloud_api')),
  status public.wa_number_status not null default 'disconnected',
  desired_state text not null default 'disconnected' check (desired_state in ('connected', 'disconnected')),
  qr_code text,
  qr_updated_at timestamptz,
  last_seen_at timestamptz,
  last_error text,
  -- Only one gateway may hold a number's socket at a time (two would corrupt the session).
  lease_owner text,
  lease_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index wa_numbers_one_default on public.wa_numbers (is_default) where is_default;

-- Baileys auth state (credentials and signal keys), encrypted by the gateway (AES-256-GCM, key only on the VPS).
-- Whoever holds these rows AND the key holds the number: service_role only.
create table public.wa_sessions (
  number_id uuid not null references public.wa_numbers (id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (number_id, key)
);

create table public.wa_chats (
  id uuid primary key default gen_random_uuid(),
  number_id uuid not null references public.wa_numbers (id) on delete cascade,
  -- WhatsApp id of the other side: '<digits>@s.whatsapp.net' or a hidden id '<n>@lid'.
  remote_jid text not null check (length(remote_jid) between 3 and 200),
  -- Real phone of the other side when WhatsApp tells us (null for a hidden id without a known phone).
  remote_phone_e164 text check (remote_phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  push_name text check (length(push_name) <= 200),
  contact_id uuid references public.contacts (id) on delete set null,
  match_method public.wa_match_method,
  matched_at timestamptz,
  matched_by uuid references auth.users (id) on delete set null,
  last_message_at timestamptz,
  last_message_preview text,
  unread_count int not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now(),
  unique (number_id, remote_jid),
  check ((contact_id is null) = (match_method is null))
);
create index wa_chats_number_last_idx on public.wa_chats (number_id, last_message_at desc nulls last);
create index wa_chats_contact_idx on public.wa_chats (contact_id) where contact_id is not null;

create table public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.wa_chats (id) on delete cascade,
  number_id uuid not null references public.wa_numbers (id) on delete cascade,
  -- WhatsApp message id. Outgoing panel messages get theirs when the gateway claims them (it picks the id itself,
  -- so the copy WhatsApp echoes back is recognised as the same message and not stored twice).
  wa_message_id text check (length(wa_message_id) between 1 and 128),
  direction public.wa_direction not null,
  source public.wa_source not null,
  sender_staff_id uuid references public.staff (user_id) on delete set null,
  body text check (length(body) <= 4096),
  media_path text,
  media_mime text,
  media_size bigint,
  media_name text,
  status public.wa_message_status not null,
  error text,
  attempts int not null default 0,
  wa_timestamp timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (number_id, wa_message_id),
  check ((direction = 'in') = (source = 'patient')),
  check (source = 'panel' or sender_staff_id is null)
);
create index wa_messages_chat_idx on public.wa_messages (chat_id, created_at);
create index wa_messages_outbox_idx on public.wa_messages (number_id, created_at) where status in ('queued', 'sending');

create table public.wa_audit (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  number_id uuid references public.wa_numbers (id) on delete set null,
  chat_id uuid references public.wa_chats (id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

-- ---------------------------------------------------------------- visibility
-- One rule, used by every policy and function: admins see all; an active employee sees chats on their own number,
-- on the general number, and of contacts whose advisor they are (any period, so a finished patient stays visible).
create function public.can_see_wa_chat(p_chat_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (
    public.is_staff() and exists (
      select 1
        from public.wa_chats c
        join public.wa_numbers n on n.id = c.number_id
       where c.id = p_chat_id
         and (
           n.owner_staff_id = auth.uid()
           or n.is_default
           or (c.contact_id is not null and exists (
                 select 1 from public.service_periods sp
                  where sp.contact_id = c.contact_id and sp.advisor_staff_id = auth.uid()))
         )
    )
  );
$$;

create function public.can_see_wa_number(p_number_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (
    public.is_staff() and exists (
      select 1 from public.wa_numbers n
       where n.id = p_number_id and (n.owner_staff_id = auth.uid() or n.is_default)
    )
  );
$$;

-- ---------------------------------------------------------------- grants and RLS
alter table public.wa_numbers enable row level security;
alter table public.wa_sessions enable row level security;
alter table public.wa_chats enable row level security;
alter table public.wa_messages enable row level security;
alter table public.wa_audit enable row level security;

revoke all on public.wa_numbers, public.wa_sessions, public.wa_chats, public.wa_messages, public.wa_audit
  from public, anon, authenticated;
grant all on public.wa_numbers, public.wa_sessions, public.wa_chats, public.wa_messages, public.wa_audit to service_role;
grant usage, select on all sequences in schema public to service_role;

-- No QR code, lease or error text for the panel through the table; admins read the QR through wa_number_qr().
grant select (id, label, phone_e164, owner_staff_id, is_default, provider, status, desired_state, last_seen_at, created_at)
  on public.wa_numbers to authenticated;
grant select on public.wa_chats, public.wa_messages to authenticated;
grant select on public.wa_audit to authenticated;

create policy wa_numbers_select on public.wa_numbers
  for select to authenticated using (public.can_see_wa_number(id));
create policy wa_chats_select on public.wa_chats
  for select to authenticated using (public.can_see_wa_chat(id));
create policy wa_messages_select on public.wa_messages
  for select to authenticated using (public.can_see_wa_chat(chat_id));
create policy wa_audit_select_admin on public.wa_audit
  for select to authenticated using (public.is_admin());
-- wa_sessions: no policy and no grant for authenticated, so the panel can never read it.

-- ---------------------------------------------------------------- panel functions (staff)
-- Queue a text reply. Returns the new message id. The gateway sends it and updates its status.
create function public.wa_enqueue_message(p_chat_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_chat public.wa_chats%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if not public.can_see_wa_chat(p_chat_id) then
    raise exception 'chat not found' using errcode = '42501';
  end if;
  if length(v_body) = 0 or length(v_body) > 4096 then
    raise exception 'message must be 1 to 4096 characters' using errcode = '22023';
  end if;
  select * into v_chat from public.wa_chats where id = p_chat_id;
  insert into public.wa_messages (chat_id, number_id, direction, source, sender_staff_id, body, status)
  values (v_chat.id, v_chat.number_id, 'out', 'panel', auth.uid(), v_body, 'queued')
  returning id into v_id;
  return v_id;
end;
$$;

create function public.wa_mark_chat_read(p_chat_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see_wa_chat(p_chat_id) then
    raise exception 'chat not found' using errcode = '42501';
  end if;
  update public.wa_chats set unread_count = 0 where id = p_chat_id and unread_count <> 0;
end;
$$;

-- ---------------------------------------------------------------- panel functions (admin)
create function public.wa_create_number(p_label text, p_owner_staff_id uuid, p_is_default boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_owner_staff_id is not null
     and not exists (select 1 from public.staff where user_id = p_owner_staff_id and active) then
    raise exception 'owner must be active staff' using errcode = '22023';
  end if;
  insert into public.wa_numbers (label, owner_staff_id, is_default)
  values (btrim(p_label), p_owner_staff_id, coalesce(p_is_default, false))
  returning id into v_id;
  insert into public.wa_audit (actor, action, number_id, detail)
  values (auth.uid(), 'number_created', v_id,
          jsonb_build_object('label', btrim(p_label), 'owner', p_owner_staff_id, 'is_default', coalesce(p_is_default, false)));
  return v_id;
end;
$$;

-- connected: the gateway opens the socket (shows a QR when there is no session).
-- disconnected: the gateway closes the socket but keeps the session.
-- logout: the gateway logs the linked device out and deletes the session; a new QR is needed afterwards.
create function public.wa_set_desired_state(p_number_id uuid, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_state not in ('connected', 'disconnected', 'logout') then
    raise exception 'unknown state' using errcode = '22023';
  end if;
  if p_state = 'logout' then
    -- Deleting the session here makes the gateway drop its socket; the linked device then disappears from the phone
    -- the next time WhatsApp checks (the phone can also remove it under "Linked devices").
    delete from public.wa_sessions where number_id = p_number_id;
    update public.wa_numbers
       set desired_state = 'disconnected', status = 'logged_out', qr_code = null, qr_updated_at = null
     where id = p_number_id;
  else
    update public.wa_numbers set desired_state = p_state where id = p_number_id;
  end if;
  if not found then
    raise exception 'number not found' using errcode = '22023';
  end if;
  insert into public.wa_audit (actor, action, number_id, detail)
  values (auth.uid(), 'number_' || p_state, p_number_id, '{}'::jsonb);
end;
$$;

create function public.wa_number_qr(p_number_id uuid)
returns table (status public.wa_number_status, qr_code text, qr_updated_at timestamptz, last_error text)
language sql stable security definer set search_path = '' as $$
  select n.status, n.qr_code, n.qr_updated_at, n.last_error
    from public.wa_numbers n
   where n.id = p_number_id and public.is_admin();
$$;

-- ---------------------------------------------------------------- gateway functions (service_role)
-- Lease: returns true when p_owner holds (or just took) the number for p_seconds more.
create function public.wa_acquire_lease(p_number_id uuid, p_owner text, p_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.wa_numbers
     set lease_owner = p_owner, lease_until = now() + make_interval(secs => greatest(p_seconds, 10))
   where id = p_number_id
     and (lease_owner is null or lease_owner = p_owner or lease_until is null or lease_until < now());
  return found;
end;
$$;

create function public.wa_release_lease(p_number_id uuid, p_owner text) returns void
language sql security definer set search_path = '' as $$
  update public.wa_numbers set lease_owner = null, lease_until = null
   where id = p_number_id and lease_owner = p_owner;
$$;

-- Stores one message seen on the linked device: from the other side, or written on our phone (p_from_me).
-- Idempotent on (number, wa_message_id): a second delivery returns 'duplicate' and changes nothing.
-- Creates the chat on first contact and matches it ONLY to a contact with exactly this verified phone number.
create function public.wa_ingest_message(
  p_number_id uuid,
  p_remote_jid text,
  p_remote_phone text,
  p_push_name text,
  p_wa_message_id text,
  p_from_me boolean,
  p_body text,
  p_media_path text default null,
  p_media_mime text default null,
  p_media_size bigint default null,
  p_media_name text default null,
  p_wa_timestamp timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_chat public.wa_chats%rowtype;
  v_phone text := nullif(btrim(coalesce(p_remote_phone, '')), '');
  v_contact uuid;
  v_id uuid;
  v_at timestamptz := coalesce(p_wa_timestamp, now());
  v_preview text;
begin
  if p_wa_message_id is null or p_wa_message_id = '' then
    raise exception 'wa_message_id required' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{6,14}$' then
    v_phone := null;
  end if;

  -- Fast path for redeliveries (also covers the echo of a message we sent from the panel).
  if exists (select 1 from public.wa_messages where number_id = p_number_id and wa_message_id = p_wa_message_id) then
    return jsonb_build_object('status', 'duplicate');
  end if;

  insert into public.wa_chats (number_id, remote_jid, remote_phone_e164, push_name)
  values (p_number_id, p_remote_jid, v_phone, left(nullif(btrim(p_push_name), ''), 200))
  on conflict (number_id, remote_jid) do nothing;
  select * into v_chat from public.wa_chats
   where number_id = p_number_id and remote_jid = p_remote_jid
   for update;

  -- Learn the phone later if WhatsApp revealed it only now.
  if v_chat.remote_phone_e164 is null and v_phone is not null then
    update public.wa_chats set remote_phone_e164 = v_phone where id = v_chat.id;
    v_chat.remote_phone_e164 := v_phone;
  end if;
  if not p_from_me and nullif(btrim(p_push_name), '') is not null then
    update public.wa_chats set push_name = left(btrim(p_push_name), 200) where id = v_chat.id;
  end if;

  -- Matching: exact verified phone, one live contact, nothing else.
  if v_chat.contact_id is null and v_chat.remote_phone_e164 is not null then
    select c.id into v_contact
      from public.contacts c
     where c.phone_e164 = v_chat.remote_phone_e164
       and c.phone_verified_at is not null
       and c.anonymized_at is null;
    if v_contact is not null then
      update public.wa_chats
         set contact_id = v_contact, match_method = 'verified_phone', matched_at = now()
       where id = v_chat.id;
      v_chat.contact_id := v_contact;
    end if;
  end if;

  insert into public.wa_messages (
    chat_id, number_id, wa_message_id, direction, source, body,
    media_path, media_mime, media_size, media_name, status, wa_timestamp, sent_at
  ) values (
    v_chat.id, p_number_id, p_wa_message_id,
    case when p_from_me then 'out' else 'in' end::public.wa_direction,
    case when p_from_me then 'phone' else 'patient' end::public.wa_source,
    left(p_body, 4096), p_media_path, p_media_mime, p_media_size, left(p_media_name, 200),
    case when p_from_me then 'sent' else 'received' end::public.wa_message_status,
    p_wa_timestamp, case when p_from_me then v_at else null end
  )
  on conflict (number_id, wa_message_id) do nothing
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  v_preview := left(coalesce(nullif(btrim(p_body), ''), case when p_media_mime is not null then '[' || split_part(p_media_mime, '/', 1) || ']' end, ''), 120);
  update public.wa_chats
     set last_message_at = greatest(coalesce(last_message_at, v_at), v_at),
         last_message_preview = v_preview,
         unread_count = unread_count + case when p_from_me then 0 else 1 end
   where id = v_chat.id;

  if v_chat.contact_id is not null and not p_from_me then
    update public.contacts
       set last_message_at = greatest(coalesce(last_message_at, v_at), v_at)
     where id = v_chat.contact_id;
  end if;

  return jsonb_build_object('status', 'inserted', 'message_id', v_id, 'chat_id', v_chat.id,
                            'contact_id', v_chat.contact_id);
end;
$$;

-- Claims up to p_limit queued panel messages of one number for sending, oldest first, and gives each the message id
-- the gateway will use (p_id_prefix + random), so the echo from WhatsApp deduplicates. A message stuck in 'sending'
-- for over 5 minutes (gateway crashed mid-send) is marked failed, never sent again: it may already have gone out.
create function public.wa_claim_outbound(p_number_id uuid, p_limit int default 10, p_id_prefix text default '3EB0')
returns table (id uuid, chat_id uuid, remote_jid text, body text, media_path text, media_mime text, wa_message_id text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.wa_messages m
     set status = 'failed', error = 'interrupted'
   where m.number_id = p_number_id and m.status = 'sending'
     and m.created_at < now() - interval '5 minutes'
     and coalesce(m.sent_at, m.created_at) < now() - interval '5 minutes';

  return query
  with picked as (
    select m.id
      from public.wa_messages m
     where m.number_id = p_number_id and m.status = 'queued'
     order by m.created_at, m.id
     limit greatest(least(coalesce(p_limit, 10), 50), 1)
     for update skip locked
  ), upd as (
    update public.wa_messages m
       set status = 'sending',
           attempts = m.attempts + 1,
           wa_message_id = coalesce(m.wa_message_id, p_id_prefix || upper(encode(public.wa_random_bytes(8), 'hex')))
      from picked
     where m.id = picked.id
    returning m.id, m.chat_id, m.body, m.media_path, m.media_mime, m.wa_message_id, m.created_at
  )
  select upd.id, upd.chat_id, c.remote_jid, upd.body, upd.media_path, upd.media_mime, upd.wa_message_id
    from upd join public.wa_chats c on c.id = upd.chat_id
   order by upd.created_at, upd.id;
end;
$$;

-- Result of a send attempt. On success the chat's preview moves forward, and the first message to a matched contact
-- closes the 24 h first-message queue (service_periods.first_message_sent_at).
create function public.wa_mark_outbound(p_message_id uuid, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_msg public.wa_messages%rowtype;
  v_contact uuid;
begin
  update public.wa_messages
     set status = case when p_ok then 'sent' else 'failed' end::public.wa_message_status,
         error = case when p_ok then null else left(p_error, 500) end,
         sent_at = case when p_ok then now() else sent_at end
   where id = p_message_id and status = 'sending'
  returning * into v_msg;
  if not found or not p_ok then
    return;
  end if;
  update public.wa_chats
     set last_message_at = greatest(coalesce(last_message_at, now()), now()),
         last_message_preview = left(coalesce(v_msg.body, ''), 120)
   where id = v_msg.chat_id
  returning contact_id into v_contact;
  if v_contact is not null then
    update public.service_periods
       set first_message_sent_at = now()
     where contact_id = v_contact and status = 'active' and first_message_sent_at is null;
  end if;
end;
$$;

-- Delivery receipts. Status only moves forward (sent -> delivered -> read); a late 'delivered' never undoes 'read'.
create function public.wa_update_status(p_number_id uuid, p_wa_message_id text, p_status public.wa_message_status)
returns void
language sql security definer set search_path = '' as $$
  update public.wa_messages
     set status = p_status
   where number_id = p_number_id and wa_message_id = p_wa_message_id and direction = 'out'
     and p_status in ('delivered', 'read')
     and (status = 'sent' or (status = 'delivered' and p_status = 'read'));
$$;

-- Random bytes without pgcrypto (on Supabase it lives in schema "extensions"; plain test Postgres has none).
create function public.wa_random_bytes(p_len int) returns bytea
language sql volatile set search_path = '' as $$
  select substring(
    decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex')
    from 1 for least(greatest(p_len, 1), 32));
$$;

-- ---------------------------------------------------------------- function privileges
revoke all on function
  public.can_see_wa_chat(uuid), public.can_see_wa_number(uuid),
  public.wa_enqueue_message(uuid, text), public.wa_mark_chat_read(uuid),
  public.wa_create_number(text, uuid, boolean), public.wa_set_desired_state(uuid, text), public.wa_number_qr(uuid),
  public.wa_acquire_lease(uuid, text, int), public.wa_release_lease(uuid, text),
  public.wa_ingest_message(uuid, text, text, text, text, boolean, text, text, text, bigint, text, timestamptz),
  public.wa_claim_outbound(uuid, int, text), public.wa_mark_outbound(uuid, boolean, text),
  public.wa_update_status(uuid, text, public.wa_message_status),
  public.wa_random_bytes(int)
  from public, anon, authenticated;

grant execute on function
  public.can_see_wa_chat(uuid), public.can_see_wa_number(uuid),
  public.wa_enqueue_message(uuid, text), public.wa_mark_chat_read(uuid),
  public.wa_create_number(text, uuid, boolean), public.wa_set_desired_state(uuid, text), public.wa_number_qr(uuid)
  to authenticated;

grant execute on function
  public.wa_acquire_lease(uuid, text, int), public.wa_release_lease(uuid, text),
  public.wa_ingest_message(uuid, text, text, text, text, boolean, text, text, text, bigint, text, timestamptz),
  public.wa_claim_outbound(uuid, int, text), public.wa_mark_outbound(uuid, boolean, text),
  public.wa_update_status(uuid, text, public.wa_message_status),
  public.wa_random_bytes(int)
  to service_role;

-- ---------------------------------------------------------------- realtime and storage (Supabase only)
-- The panel listens to chats and messages; the gateway listens to new queued messages and number changes.
-- Realtime applies the SELECT policies above to every event, so each staff member only gets their own chats.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.wa_chats, public.wa_messages, public.wa_numbers;
  end if;
end $$;

-- Private bucket for media. Only service_role reads and writes it; the panel gets short signed URLs from the server
-- after RLS confirmed the message is visible to the caller.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('wa-media', 'wa-media', false, 26214400)
    on conflict (id) do nothing;
  end if;
end $$;

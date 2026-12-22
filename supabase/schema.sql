-- Silent Help database setup (Milestone 2). STATUS: written but NOT yet run or tested.
-- Aliases or initials only. The database cannot tell a real name from an alias, so the app must warn about it.
--
-- How access works, in plain words:
--  * Each phone signs in "anonymously" (Supabase gives it a hidden ID, no email or password).
--  * A phone can only see a room after joining it with the room code.
--  * Phones can READ rooms they belong to. They cannot write to tables directly.
--    All changes go through the small functions below, which check the rules.

-- ---------- tables ----------
create table if not exists public.rooms (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create table if not exists public.members (
  room_id   uuid not null references public.rooms(id) on delete cascade,
  user_id   uuid not null,
  role      text not null check (role in ('adult','kid')),
  alias     text not null check (char_length(alias) between 1 and 12),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.alerts (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  kid_user_id uuid not null,
  kind       text not null check (kind in ('space','grownup','upset')),
  created_at timestamptz not null default now(),
  claimed_by uuid,
  claimed_at timestamptz,
  location   text check (location in ('hallway','back','here')),
  resolved_at timestamptz
);
create index if not exists alerts_room_created on public.alerts (room_id, created_at desc);

-- Counts wrong room-code guesses so nobody can try thousands of codes.
create table if not exists public.join_attempts (
  user_id uuid not null,
  at      timestamptz not null default now()
);

-- ---------- lock the tables ----------
alter table public.rooms         enable row level security;
alter table public.members       enable row level security;
alter table public.alerts        enable row level security;
alter table public.join_attempts enable row level security;

revoke all on public.rooms, public.members, public.alerts, public.join_attempts from anon, authenticated;
grant select on public.rooms, public.members, public.alerts to authenticated;

create or replace function public.is_member(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where room_id = p_room and user_id = auth.uid());
$$;

create policy rooms_read   on public.rooms   for select to authenticated using (public.is_member(id));
create policy members_read on public.members for select to authenticated using (public.is_member(room_id));
create policy alerts_read  on public.alerts  for select to authenticated using (public.is_member(room_id));
-- No insert/update/delete policies on purpose: writes only happen through the functions below.

-- ---------- functions the app calls ----------
create or replace function public.new_room_code() returns text
language plpgsql as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- 31 characters, no look-alikes (0/O, 1/I/L)
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); -- built-in random source; first 6 bytes are fully random
  result text := '';
begin
  for i in 0..5 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  return result;
end $$;

-- An adult makes a room and gets its code.
create or replace function public.create_room(p_alias text)
returns table (room_id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  loop
    v_code := public.new_room_code();
    begin
      insert into public.rooms (code) values (v_code) returning id into v_id;
      exit;
    exception when unique_violation then
      -- extremely rare: code already used, try another
    end;
  end loop;
  insert into public.members (room_id, user_id, role, alias) values (v_id, auth.uid(), 'adult', p_alias);
  return query select v_id, v_code;
end $$;

-- Join a room with its code, as an adult or as a kid device. Returns the room id, or null if the code is wrong.
create or replace function public.join_room(p_code text, p_role text, p_alias text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.join_attempts
        where user_id = auth.uid() and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too many tries, wait a few minutes';
  end if;

  select id into v_id from public.rooms where code = upper(trim(p_code)) and expires_at > now();
  if v_id is null then
    insert into public.join_attempts (user_id) values (auth.uid());
    return null;
  end if;

  insert into public.members (room_id, user_id, role, alias)
  values (v_id, auth.uid(), p_role, p_alias)
  on conflict (room_id, user_id) do update set role = excluded.role, alias = excluded.alias;
  return v_id;
end $$;

-- A kid device sends one alert.
create or replace function public.send_alert(p_room uuid, p_kind text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.members
                 where room_id = p_room and user_id = auth.uid() and role = 'kid') then
    raise exception 'not a kid device in this room';
  end if;
  insert into public.alerts (room_id, kid_user_id, kind) values (p_room, auth.uid(), p_kind)
  returning id into v_id;
  return v_id;
end $$;

-- An adult claims an alert. Only the first adult wins; everyone else gets false.
create or replace function public.claim_alert(p_alert uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  update public.alerts a
     set claimed_by = auth.uid(), claimed_at = now()
   where a.id = p_alert
     and a.claimed_by is null
     and exists (select 1 from public.members m
                 where m.room_id = a.room_id and m.user_id = auth.uid() and m.role = 'adult');
  get diagnostics v_count = row_count;
  return v_count = 1;
end $$;

-- The adult who claimed an alert says where they are taking the child.
create or replace function public.set_alert_location(p_alert uuid, p_location text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if p_location not in ('hallway', 'back', 'here') then raise exception 'bad location'; end if;
  update public.alerts
     set location = p_location
   where id = p_alert and claimed_by = auth.uid() and resolved_at is null;
  get diagnostics v_count = row_count;
  return v_count = 1;
end $$;

-- The adult who claimed an alert marks it finished. The child's screen then goes back to the buttons.
create or replace function public.resolve_alert(p_alert uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  update public.alerts
     set resolved_at = now()
   where id = p_alert and claimed_by = auth.uid() and resolved_at is null;
  get diagnostics v_count = row_count;
  return v_count = 1;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.create_room(text), public.join_room(text, text, text),
                          public.send_alert(uuid, text), public.claim_alert(uuid),
                          public.set_alert_location(uuid, text), public.resolve_alert(uuid) to authenticated;

-- ---------- lock-screen alerts (same as patch-003) ----------
-- One row per phone. Locked: the app cannot read this table at all, it can only call the two actions below.
create table if not exists public.push_subscriptions (
  user_id    uuid primary key,
  room_id    uuid not null references public.rooms(id) on delete cascade,
  endpoint   text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh     text not null check (char_length(p256dh) between 1 and 200),
  auth       text not null check (char_length(auth) between 1 and 100),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- An adult saves this phone's alert address for one room. Saving again replaces it.
create or replace function public.save_push_subscription(p_room uuid, p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.members
                 where room_id = p_room and user_id = auth.uid() and role = 'adult') then
    raise exception 'not an adult in this room';
  end if;
  -- The same phone can come back with a new hidden ID, so drop any older row with this address.
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into public.push_subscriptions (user_id, room_id, endpoint, p256dh, auth)
  values (auth.uid(), p_room, p_endpoint, p_p256dh, p_auth)
  on conflict (user_id) do update
    set room_id = excluded.room_id, endpoint = excluded.endpoint,
        p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
end $$;

create or replace function public.remove_push_subscription()
returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where user_id = auth.uid();
$$;

revoke execute on function public.save_push_subscription(uuid, text, text, text), public.remove_push_subscription() from public, anon;
grant execute on function public.save_push_subscription(uuid, text, text, text), public.remove_push_subscription() to authenticated;

-- ---------- sending alerts (same as patch-004; the trigger is in patch-005) ----------
alter table public.alerts add column if not exists pushed_at timestamptz;

-- Marks an alert as sent and returns the adult phones to tell. Works once per alert.
create or replace function public.take_alert_for_push(p_alert uuid)
returns table (alias text, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_room uuid; v_kid uuid;
begin
  update public.alerts a set pushed_at = now()
   where a.id = p_alert and a.pushed_at is null and a.claimed_by is null
     and a.created_at > now() - interval '5 minutes'
  returning a.room_id, a.kid_user_id into v_room, v_kid;
  if v_room is null then return; end if;
  return query
    select coalesce((select k.alias from public.members k where k.room_id = v_room and k.user_id = v_kid), 'A child'),
           s.endpoint, s.p256dh, s.auth
      from public.push_subscriptions s
      join public.members m on m.room_id = s.room_id and m.user_id = s.user_id and m.role = 'adult'
     where s.room_id = v_room;
end $$;

create or replace function public.drop_push_subscription(p_endpoint text)
returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

-- Only the server-side function may call these. Phones cannot.
revoke execute on function public.take_alert_for_push(uuid), public.drop_push_subscription(text) from public, anon, authenticated;
grant execute on function public.take_alert_for_push(uuid), public.drop_push_subscription(text) to service_role;

-- Live updates to subscribed phones (only rows they are allowed to read are delivered).
alter table public.alerts replica identity full;
alter publication supabase_realtime add table public.alerts;

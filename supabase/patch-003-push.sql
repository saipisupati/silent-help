-- Patch 003 (Milestone 4a): where to send each adult phone's lock-screen alerts.
-- Run once in the Supabase SQL Editor, AFTER patch-002.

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

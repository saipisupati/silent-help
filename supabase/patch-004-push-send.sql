-- Patch 004 (Milestone 4b): what the sending function is allowed to do.
-- Run once in the Supabase SQL Editor, AFTER patch-003.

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

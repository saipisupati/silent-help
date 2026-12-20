-- Patch 002 (Milestone 3): where the adult is taking the child, and when an alert is finished.
-- Run once in the Supabase SQL Editor, AFTER schema.sql and patch-001. STATUS: written, not yet run.

alter table public.alerts
  add column if not exists location text check (location in ('hallway', 'back', 'here')),
  add column if not exists resolved_at timestamptz;

-- Send full rows with live updates so phones see claims and locations right away.
alter table public.alerts replica identity full;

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

revoke execute on function public.set_alert_location(uuid, text), public.resolve_alert(uuid) from public, anon;
grant execute on function public.set_alert_location(uuid, text), public.resolve_alert(uuid) to authenticated;

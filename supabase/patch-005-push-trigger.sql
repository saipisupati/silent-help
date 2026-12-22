-- Patch 005 (Milestone 4b): call the sending function whenever a new alert is saved.
-- Run once, AFTER patch-004 and after the function "send-alert-push" is deployed.

create extension if not exists pg_net;

create or replace function public.notify_new_alert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://vuafgtkrawvuvcsijgir.supabase.co/functions/v1/send-alert-push',
    body := jsonb_build_object('alert_id', new.id)
  );
  return new;
exception when others then
  return new; -- a failed push must never stop the alert itself from being saved
end $$;

revoke execute on function public.notify_new_alert() from public, anon, authenticated;
drop trigger if exists alerts_push on public.alerts;
create trigger alerts_push after insert on public.alerts for each row execute function public.notify_new_alert();

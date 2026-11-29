-- Mail the operator about new profile reports (Apple guideline 1.2: act on
-- reports within 24 hours). A trigger pings the Edge Function report-notify;
-- the function claims unsent reports through a service-role-only RPC and
-- mails them. The ping carries no data, so calling the function from
-- elsewhere can never mail anything but real, not yet notified reports.
alter table private.sk_profile_reports add column notified_at timestamptz;
create index sk_profile_reports_unnotified on private.sk_profile_reports(created_at) where notified_at is null;
-- Reports that exist before this feature are already known to the operator.
update private.sk_profile_reports set notified_at = created_at where notified_at is null;

-- pg_net sends the ping asynchronously. It is missing in the local PGlite
-- test database, where the trigger then does nothing.
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available: %', sqlerrm;
end $$;

create function private.sk_ping_report_notify() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if to_regnamespace('net') is not null then
    begin
      execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := ''{"Content-Type":"application/json"}''::jsonb)'
        using 'https://jujvkphobubxmylekkvd.supabase.co/functions/v1/report-notify';
    exception when others then
      -- A failed ping must never block a report; the keep-alive job retries.
      raise warning 'report-notify ping failed: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
revoke all on function private.sk_ping_report_notify() from public, anon, authenticated;
create trigger sk_profile_reports_notify after insert on private.sk_profile_reports
  for each statement execute function private.sk_ping_report_notify();

-- Claims up to 20 unsent reports and marks them as notified.
create function public.sk_claim_report_notifications() returns jsonb language sql security definer set search_path='' as $$
  with claimed as (
    update private.sk_profile_reports r set notified_at = now()
    where r.id in (select id from private.sk_profile_reports where notified_at is null order by created_at limit 20 for update skip locked)
    returning r.id, r.reason, r.details, r.display_name, r.photo_path is not null as has_photo, r.created_at
  )
  select coalesce(jsonb_agg(to_jsonb(claimed) order by created_at), '[]'::jsonb) from claimed;
$$;
revoke all on function public.sk_claim_report_notifications() from public, anon, authenticated;
grant execute on function public.sk_claim_report_notifications() to service_role;

-- Puts claimed reports back when the mail could not be sent.
create function public.sk_release_report_notifications(p_ids uuid[]) returns void language sql security definer set search_path='' as $$
  update private.sk_profile_reports set notified_at = null where id = any(p_ids);
$$;
revoke all on function public.sk_release_report_notifications(uuid[]) from public, anon, authenticated;
grant execute on function public.sk_release_report_notifications(uuid[]) to service_role;

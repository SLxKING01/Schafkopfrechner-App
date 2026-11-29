-- Keep-alive target for the scheduled GitHub workflow. The free plan pauses
-- projects after a week without activity; this read-only function gives the
-- workflow a cheap database round trip without exposing any data.
create function public.sk_keepalive() returns timestamptz language sql stable set search_path='' as $$
  select now()
$$;
revoke all on function public.sk_keepalive() from public;
grant execute on function public.sk_keepalive() to anon, authenticated;

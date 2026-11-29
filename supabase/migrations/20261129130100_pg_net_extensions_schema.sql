-- Supabase advisor 0014: keep pg_net out of the public schema. pg_net is not
-- relocatable, so it is recreated (its queue was empty). Its functions stay
-- in the net schema. Skipped in the local PGlite test database.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    drop extension if exists pg_net;
    create extension pg_net with schema extensions;
  end if;
end $$;

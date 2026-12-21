begin;
insert into auth.users(id) values
  ('25000000-0000-4000-8000-000000000001'),
  ('25000000-0000-4000-8000-000000000002'),
  ('25000000-0000-4000-8000-000000000003');
insert into public.sk_live_tables(id,owner_id,payload) values (
  '25000000-0000-4000-8000-000000000010','25000000-0000-4000-8000-000000000001',
  '{"currentTable":{"id":"25000000-0000-4000-8000-000000000010","name":"Löschtisch","isActive":true},
    "players":[{"id":"owner","userId":"25000000-0000-4000-8000-000000000001","name":"Owner"},
               {"id":"seat","userId":"25000000-0000-4000-8000-000000000002","name":"Seat"},
               {"id":"third","userId":"25000000-0000-4000-8000-000000000003","name":"Third"}],
    "rounds":[{"id":"deletion-test-round","tableId":"25000000-0000-4000-8000-000000000010",
      "createdAt":"2026-12-21T10:00:00Z","winnerId":"owner","loserIds":["seat"],"amount":1}],
    "balances":[],"settlements":[],"activeGame":true}');
-- The third player left: a frozen copy keeps the evening in their statistics.
set local role authenticated;
select set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000003',true);
select public.sk_exit_table('25000000-0000-4000-8000-000000000020',
  '25000000-0000-4000-8000-000000000010','25000000-0000-4000-8000-000000000003');
do $$ begin
  if jsonb_array_length(public.sk_exited_table_history()) <> 1
  then raise exception 'The exit did not keep a frozen copy.'; end if;
end $$;

-- A participant who did not create the table cannot delete it.
select set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000002',true);
do $$ begin
  begin
    perform public.sk_delete_table('25000000-0000-4000-8000-000000000010');
    raise exception 'A participant deleted a table they did not create.';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The creator deletes it for everyone; repeating the request succeeds.
select set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000001',true);
select public.sk_delete_table('25000000-0000-4000-8000-000000000010');
select public.sk_delete_table('25000000-0000-4000-8000-000000000010');
reset role;
do $$ begin
  if exists(select 1 from public.sk_live_tables where id='25000000-0000-4000-8000-000000000010')
    or exists(select 1 from public.sk_live_members where table_id='25000000-0000-4000-8000-000000000010')
    or exists(select 1 from private.sk_table_access_exits where table_id='25000000-0000-4000-8000-000000000010')
    or exists(select 1 from private.sk_round_identities where table_id='25000000-0000-4000-8000-000000000010')
  then raise exception 'Deleting left parts of the table behind.'; end if;
end $$;

-- The games vanish from the statistics of the player who had left, too.
set local role authenticated;
select set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000003',true);
do $$ begin
  if public.sk_exited_table_history() <> '[]'::jsonb
  then raise exception 'The deleted table stayed in a former player''s history.'; end if;
end $$;
reset role;
rollback;

-- F18: when a player loses access to a shared table (removed by the creator
-- or leaving), their device drops its copy and the evening vanished from
-- their statistics and balance. The exit now keeps a frozen copy of the table
-- as it was at that moment, and the player can read it back.

alter table private.sk_table_access_exits add column snapshot jsonb;

create function private.sk_table_snapshot(p_payload jsonb, p_until timestamptz)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'name', coalesce(p_payload#>>'{currentTable,name}', 'Tisch'),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p->>'id', 'name', p->>'name'))
      from jsonb_array_elements(coalesce(p_payload->'players','[]'::jsonb)) p
    ), '[]'::jsonb),
    'rounds', coalesce((
      select jsonb_agg(r)
      from jsonb_array_elements(coalesce(p_payload->'rounds','[]'::jsonb)) r
      where p_until is null or (r->>'createdAt')::timestamptz <= p_until
    ), '[]'::jsonb)
  );
$$;
revoke all on function private.sk_table_snapshot(jsonb,timestamptz) from public,anon,authenticated;

create function private.sk_access_exit_snapshot() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.snapshot is null then
    select private.sk_table_snapshot(t.payload, null) into new.snapshot
    from public.sk_live_tables t where t.id = new.table_id;
  end if;
  return new;
end $$;
revoke all on function private.sk_access_exit_snapshot() from public,anon,authenticated;

create trigger sk_access_exit_snapshot
  before insert on private.sk_table_access_exits
  for each row execute function private.sk_access_exit_snapshot();

-- Earlier exits: rebuild from the live table, limited to rounds entered
-- before the exit.
update private.sk_table_access_exits e
  set snapshot = private.sk_table_snapshot(t.payload, e.exited_at)
  from public.sk_live_tables t
  where t.id = e.table_id and e.snapshot is null;

create function private.sk_exited_table_history() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'tableId', e.table_id,
    'playerId', e.player_id,
    'exitedAt', e.exited_at,
    'name', e.snapshot->>'name',
    'players', (
      select coalesce(jsonb_agg(case when p->>'id' = e.player_id
        then p || jsonb_build_object('userId', auth.uid()) else p end), '[]'::jsonb)
      from jsonb_array_elements(e.snapshot->'players') p
    ),
    'rounds', e.snapshot->'rounds'
  ) order by e.exited_at desc), '[]'::jsonb)
  from private.sk_table_access_exits e
  where e.user_id = auth.uid() and e.rejoined_at is null and e.snapshot is not null;
$$;
revoke all on function private.sk_exited_table_history() from public,anon;
grant execute on function private.sk_exited_table_history() to authenticated;

create function public.sk_exited_table_history() returns jsonb
language sql stable set search_path='' as $$
  select private.sk_exited_table_history();
$$;
revoke all on function public.sk_exited_table_history() from public,anon;
grant execute on function public.sk_exited_table_history() to authenticated;

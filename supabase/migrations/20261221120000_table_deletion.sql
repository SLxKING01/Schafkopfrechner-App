-- The creator of a shared table can delete it for everyone, running or not.
-- Its games vanish completely: invitations, members, payment events and the
-- frozen copies of players who left go with the table (on delete cascade),
-- the round registry is cleared here. Everyone else can only leave.

create function private.sk_delete_table(p_table_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  target public.sk_live_tables;
begin
  if actor is null then
    raise exception 'Bitte anmelden.' using errcode='42501';
  end if;
  select * into target from public.sk_live_tables where id=p_table_id for update;
  -- Deleted already: a repeated request succeeds.
  if target.id is null then return; end if;
  if target.owner_id<>actor then
    raise exception 'Nur der Ersteller kann diesen Tisch löschen.' using errcode='42501';
  end if;
  delete from private.sk_round_identities where table_id=p_table_id;
  delete from private.sk_round_identity_backups where table_id=p_table_id;
  delete from public.sk_live_tables where id=p_table_id;
end $$;
revoke all on function private.sk_delete_table(uuid) from public,anon;
grant execute on function private.sk_delete_table(uuid) to authenticated;

create function public.sk_delete_table(p_table_id uuid) returns void
language sql security invoker set search_path='' as $$
  select private.sk_delete_table(p_table_id);
$$;
revoke all on function public.sk_delete_table(uuid) from public,anon;
grant execute on function public.sk_delete_table(uuid) to authenticated;

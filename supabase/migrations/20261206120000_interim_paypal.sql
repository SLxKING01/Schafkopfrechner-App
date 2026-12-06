-- F13: "Mit PayPal bezahlen" in the interim settlement of a running shared
-- table. The client works out who pays whom; the server only gives a member
-- who is behind the PayPal.Me handles of linked players who are ahead, so a
-- handle is never shown to someone who owes its owner nothing.
create or replace function private.sk_read_interim_paypal(p_table_id uuid)
returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'recipientId',recipient->>'userId','handle',link.handle
  )),'[]'::jsonb)
  from public.sk_live_tables t
  join public.sk_live_members m on m.table_id=t.id and m.user_id=auth.uid()
  cross join lateral jsonb_array_elements(t.payload->'players') me
  cross join lateral jsonb_array_elements(t.payload->'players') recipient
  join private.sk_paypal_me_links link on link.user_id::text=recipient->>'userId'
  where t.id=p_table_id
    and t.payload->>'activeGame' is distinct from 'false'
    and me->>'userId'=auth.uid()::text
    and recipient->>'userId' is distinct from auth.uid()::text
    and exists(select 1 from jsonb_array_elements(coalesce(t.payload->'balances','[]'::jsonb)) b
      where b->>'playerId'=me->>'id' and (b->>'amount')::numeric<0)
    and exists(select 1 from jsonb_array_elements(coalesce(t.payload->'balances','[]'::jsonb)) b
      where b->>'playerId'=recipient->>'id' and (b->>'amount')::numeric>0);
$$;
revoke all on function private.sk_read_interim_paypal(uuid) from public,anon;
grant execute on function private.sk_read_interim_paypal(uuid) to authenticated;

create or replace function public.sk_read_interim_paypal(p_table_id uuid)
returns jsonb
language sql stable set search_path='' as $$
  select private.sk_read_interim_paypal(p_table_id);
$$;
revoke all on function public.sk_read_interim_paypal(uuid) from public,anon;
grant execute on function public.sk_read_interim_paypal(uuid) to authenticated;

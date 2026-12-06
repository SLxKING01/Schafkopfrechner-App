-- F17: the dashboard counted a payment confirmed through the settlement
-- journal as still open, because it only looked at the legacy isPaid flag.
-- This returns, for every closed shared table the caller is a member of, how
-- many payments are neither marked paid nor confirmed by the latest
-- confirm/undo_confirm event.
create or replace function private.sk_read_open_payment_counts()
returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('tableId',t.id,'open',counts.open)),'[]'::jsonb)
  from public.sk_live_tables t
  join public.sk_live_members m on m.table_id=t.id and m.user_id=auth.uid()
  cross join lateral (
    select count(*) as open
    from jsonb_array_elements(coalesce(t.payload->'settlements','[]'::jsonb)) s
    where (s->>'isPaid')::boolean is not true
      and coalesce((
        select se.action from private.sk_settlement_events se
        where se.table_id=t.id and se.payment_id=s->>'id'
          and se.action in ('confirm','undo_confirm')
        order by se.sequence desc limit 1
      ),'')<>'confirm'
  ) counts
  where t.payload->>'activeGame'='false';
$$;
revoke all on function private.sk_read_open_payment_counts() from public,anon;
grant execute on function private.sk_read_open_payment_counts() to authenticated;

create or replace function public.sk_read_open_payment_counts()
returns jsonb
language sql stable set search_path='' as $$
  select private.sk_read_open_payment_counts();
$$;
revoke all on function public.sk_read_open_payment_counts() from public,anon;
grant execute on function public.sk_read_open_payment_counts() to authenticated;

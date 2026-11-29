-- #48: "Mit PayPal bezahlen" in "Frühere Abrechnungen". Like the live
-- checkout, a payment carries the recipient's PayPal.Me handle only when the
-- former participant is the payer; the client still hides the button once
-- the payment is reported, confirmed, paid or carried into a correction.
create or replace function private.sk_personal_settlements() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'tableId',t.id,'name',t.payload#>>'{currentTable,name}',
    'active',coalesce((t.payload->>'activeGame')::boolean,true),
    'playerId',e.player_id,'exitedAt',e.exited_at,
    'balance',balance.amount,'payments',payments.items,'events',events.items
  ) order by e.exited_at desc),'[]'::jsonb)
  from private.sk_table_access_exits e
  join public.sk_live_tables t on t.id=e.table_id
  left join lateral (
    select (b->'amount') as amount
    from jsonb_array_elements(coalesce(t.payload->'balances','[]'::jsonb)) b
    where t.payload->>'activeGame'='false' and b->>'playerId'=e.player_id limit 1
  ) balance on true
  cross join lateral (
    select coalesce(jsonb_agg(s || jsonb_build_object(
      'fromName',(select p->>'name' from jsonb_array_elements(t.payload->'players') p where p->>'id'=s->>'fromPlayerId'),
      'toName',(select p->>'name' from jsonb_array_elements(t.payload->'players') p where p->>'id'=s->>'toPlayerId'),
      'locked',exists(select 1 from jsonb_array_elements(coalesce(t.payload#>'{currentTable,settlementRevisions}','[]'::jsonb)) r
        where r->'carriedPaymentIds' ? (s->>'id')),
      'paypalHandle',case when s->>'fromPlayerId'=e.player_id then (
        select link.handle from jsonb_array_elements(t.payload->'players') p
        join private.sk_paypal_me_links link on link.user_id::text=p->>'userId'
        where p->>'id'=s->>'toPlayerId' limit 1) end
    )), '[]'::jsonb) as items
    from jsonb_array_elements(coalesce(t.payload->'settlements','[]'::jsonb)) s
    where t.payload->>'activeGame'='false' and e.player_id in (s->>'fromPlayerId',s->>'toPlayerId')
  ) payments
  cross join lateral (
    select coalesce(jsonb_agg(to_jsonb(se)-'table_id'-'sequence'-'actor_id'
      || jsonb_build_object('actor_id',case when se.actor_id=e.user_id then se.actor_id else null end)
      order by se.sequence),'[]'::jsonb) as items
    from private.sk_settlement_events se where se.table_id=t.id and exists(
      select 1 from jsonb_array_elements(payments.items) p where p->>'id'=se.payment_id)
  ) events
  where e.user_id=auth.uid() and e.rejoined_at is null;
$$;

-- Isolated PGlite fixture only (scripts/verify-shared-database.cjs).
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin
 perform public.sk_report_profile('00000000-0000-4000-8000-000000000002','photo','Testmeldung');
 begin perform public.sk_claim_report_notifications(); raise exception 'Users can claim notifications'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$ declare claimed jsonb; again jsonb; begin
 claimed := public.sk_claim_report_notifications();
 assert jsonb_array_length(claimed) = 1, 'New report not claimed';
 assert claimed->0->>'reason' = 'photo' and claimed->0->>'details' = 'Testmeldung', 'Claimed report incomplete';
 again := public.sk_claim_report_notifications();
 assert jsonb_array_length(again) = 0, 'Report claimed twice';
 perform public.sk_release_report_notifications(array[(claimed->0->>'id')::uuid]);
 again := public.sk_claim_report_notifications();
 assert jsonb_array_length(again) = 1, 'Released report not claimable again';
end $$;
rollback;
begin;
set local role anon;
do $$ begin
 begin perform public.sk_claim_report_notifications(); raise exception 'Anonymous claim allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;

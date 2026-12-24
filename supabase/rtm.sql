create or replace function public.psl_rtm_choice(choice text, amount bigint, deadline bigint, player text, auction text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $rtm$
declare s jsonb; r jsonb; team text; phase text;
begin
 select franchise_id into team from public.psl_user_roles where user_id=auth.uid() and role='team_owner';
 select state into s from public.psl_auction_rooms where room_id='psl12-main' for update;
 r:=s->'rtmState'; phase:=r->>'stage';
 if team is null or s#>>'{settings,id}' is distinct from auction or s->>'auctionStatus' is distinct from 'Live'
 or r->>'active' is distinct from 'true' or r->>'playerId' is distinct from player or r ? 'answer'
 or deadline is null or (r->>'expiresAt')::bigint is distinct from deadline or deadline<=extract(epoch from clock_timestamp())*1000
 then raise exception 'RTM window closed'; end if;
 if team is distinct from (case when phase='awaiting_raise' then r->>'highestBidderFranchiseId' else r->>'originalFranchiseId' end)
 or choice is null or not ((phase='prompt_rtm' and choice in ('exercise','decline')) or (phase='awaiting_raise' and choice in ('raise','hold')) or (phase='rtm_decision' and choice in ('match','pass')))
 then raise exception 'Invalid RTM choice'; end if;
 if choice='raise' and (amount is null or amount<=(r->>'initialBidAmount')::bigint or amount>(select (f->>'remainingPurse')::bigint from jsonb_array_elements(s->'franchises') f where f->>'id'=team))
 then raise exception 'Invalid raise'; end if;
 update public.psl_auction_rooms set state=jsonb_set(s,'{rtmState,answer}',jsonb_build_object('choice',choice,'amount',amount)) where room_id='psl12-main';
end $rtm$;
revoke all on function public.psl_rtm_choice(text,bigint,bigint,text,text) from public,anon;
grant execute on function public.psl_rtm_choice(text,bigint,bigint,text,text) to authenticated;

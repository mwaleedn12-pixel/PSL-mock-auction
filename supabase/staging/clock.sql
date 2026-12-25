-- One transaction per decision. hd_tick also runs without an open browser.
create function public.hd_can_buy(s jsonb, f text, price bigint) returns boolean language sql stable set search_path=pg_catalog,public as $$
 select coalesce((select price>0 and price >= (p->>'basePrice')::bigint
   and size < coalesce((cfg->>'maxSquadSize')::int,20)
   and (not coalesce((p->>'isOverseas')::boolean,false) or foreign_count<coalesce((cfg->>'maxOverseasSquad')::int,7))
   and (team->>'remainingPurse')::bigint-price>=greatest(0,coalesce((cfg->>'minSquadSize')::int,16)-size-1)*coalesce((cfg#>>'{basePrices,0,price}')::bigint,6000000)
 from jsonb_array_elements(s->'franchises') team,
 (select s->'settings' cfg, s->'players'->((s->>'currentPlayerIndex')::int) p) a,
 (select count(*) as size,count(*) filter(where (x->>'isOverseas')::boolean) foreign_count from jsonb_array_elements(s->'players') x where x->>'soldToFranchiseId'=f) b
 where team->>'id'=f),false)
$$;

create function public.hd_step(r text, action text, amount bigint default null, deadline bigint default null, player text default null)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare s jsonb; cfg jsonb; d jsonb; p jsonb; b jsonb; oldteam jsonb; team jsonb;
 idx int; pos int; ms bigint; stage text; winner text; prev text; actor text; sale bigint; use_card boolean:=false;
 tag text; finish bigint; log jsonb; clip text; increment_by bigint; next_id text; q jsonb;
begin
 select state into strict s from public.hd_rooms where room_id=r for update;
 ms:=floor(extract(epoch from clock_timestamp())*1000);
 idx:=(s->>'currentPlayerIndex')::int;
 cfg:=s->'settings'; p:=s->'players'->idx; b:=s->'currentBids'->-1; d:=s->'rtmState';
 stage:=d->>'stage'; winner:=b->>'franchiseId'; sale:=(b->>'amount')::bigint; prev:=p->>'previousFranchiseId';
 if s->>'auctionStatus' is distinct from 'Live' or idx is null or idx<0 or p is null then raise exception 'No active lot'; end if;
 if action='tick' and p->>'status' in ('sold','unsold') then
   if (s#>>'{announcementOverlay,expiresAt}')::bigint>ms then return; end if;
   q:=coalesce(cfg->'openingQueue','[]');
   if cfg->>'autoOpenNext'='false' then
     cfg:=jsonb_set(cfg,'{customQueue}',q||coalesce(cfg->'customQueue','[]')); q:='[]';
   end if;
   idx:=-1;
   while jsonb_array_length(q)>0 loop
     next_id:=q->>0; q:=q-0;
     select ord-1 into idx from jsonb_array_elements(s->'players') with ordinality t(x,ord) where x->>'id'=next_id and x->>'status'='upcoming';
     exit when found;
   end loop;
   idx:=coalesce(idx,-1);
   finish:=greatest(5,least(180,coalesce((cfg->>'defaultTimerSeconds')::int,30)));
   cfg:=(cfg-'openedAt')||jsonb_build_object('openingQueue',q);
   if idx>=0 then cfg:=cfg||jsonb_build_object('openedAt',ms); end if;
   update public.hd_rooms set state=s||jsonb_build_object('settings',cfg,'announcementOverlay',null,'currentBids','[]'::jsonb,
    'franchiseStatuses','{}'::jsonb,'currentPlayerIndex',idx,'isTimerRunning',idx>=0,'timer',finish,
    'timerExpiresAt',case when idx>=0 then ms+finish*1000 end) where room_id=r;
   return;
 end if;
 if p->>'status' is distinct from 'upcoming' then raise exception 'Lot closed'; end if;
 if stage is not null then
   if d->>'playerId' is distinct from p->>'id' or d->>'highestBidderFranchiseId' is distinct from winner then raise exception 'Stale RTM'; end if;
   if action='tick' then
     if (d->>'expiresAt')::bigint>ms then return; end if;
     action:=case stage when 'awaiting_raise' then 'hold' when 'prompt_rtm' then 'decline' else 'pass' end;
   else
     select franchise_id into actor from public.hd_seats where room_id=r and user_id=auth.uid() and role='team_owner';
     if actor is null or actor is distinct from (case when stage='awaiting_raise' then winner else prev end)
       or deadline is null or deadline<=ms or deadline is distinct from (d->>'expiresAt')::bigint or player is distinct from p->>'id' then raise exception 'Invalid or expired decision'; end if;
   end if;
   if stage='prompt_rtm' and action='exercise' then
     update public.hd_rooms set state=jsonb_set(s,'{rtmState}',d||jsonb_build_object('stage','awaiting_raise','expiresAt',ms+30000)) where room_id=r; return;
   elsif stage='awaiting_raise' and action in ('hold','raise') then
     select (x->>'increment')::bigint into increment_by from jsonb_array_elements(cfg->'basePrices') x where (x->>'price')::bigint<=sale order by (x->>'price')::bigint desc limit 1;
     if action='raise' and (amount is null or amount<sale+greatest(1,coalesce(increment_by,250000)) or not public.hd_can_buy(s,winner,amount)) then raise exception 'Invalid raise'; end if;
     update public.hd_rooms set state=jsonb_set(s,'{rtmState}',d||jsonb_build_object('stage','rtm_decision','expiresAt',ms+30000,
       'revisedBidAmount',case when action='raise' then amount else sale end)) where room_id=r; return;
   elsif stage='rtm_decision' and action in ('match','pass') then
     sale:=(d->>'revisedBidAmount')::bigint;
     if action='match' then winner:=prev; use_card:=true; end if;
   elsif stage<>'prompt_rtm' or action is distinct from 'decline' then raise exception 'Wrong decision stage'; end if;
 else
   if action='tick' then
     if s->>'isTimerRunning' is distinct from 'true' or (s->>'timerExpiresAt')::bigint>ms then return; end if;
     if cfg->>'autoCloseBidding'='false' then
       update public.hd_rooms set state=s||'{"isTimerRunning":false,"timerExpiresAt":null,"timer":0}' where room_id=r; return;
     end if;
   elsif action is distinct from 'close' or player is distinct from p->>'id' or amount is distinct from sale or
    deadline is distinct from (s->>'timerExpiresAt')::bigint or not exists(select from public.hd_seats where room_id=r and user_id=auth.uid() and role='admin') then raise exception 'Lot changed'; end if;
   if winner is not null and prev<>winner and cfg->>'enableRTM'='true' and public.hd_can_buy(s,prev,sale) then
     select x into oldteam from jsonb_array_elements(s->'franchises') x where x->>'id'=prev;
     if coalesce((oldteam->>'rtmCardsLeft')::int,2)>0 then
       d:=jsonb_build_object('active',true,'playerId',p->>'id','originalFranchiseId',prev,'originalFranchiseName',oldteam->>'name',
         'highestBidderFranchiseId',winner,'highestBidderFranchiseName',b->>'franchiseName','initialBidAmount',sale,'stage','prompt_rtm','expiresAt',ms+30000);
       update public.hd_rooms set state=s||jsonb_build_object('rtmState',d,'isTimerRunning',false,'timerExpiresAt',null,'timer',0) where room_id=r; return;
     end if;
   end if;
 end if;
 tag:=case when winner is null then 'unsold' else 'sold' end;
 if winner is not null then
   if not public.hd_can_buy(s,winner,sale) then raise exception 'Invalid winning offer'; end if;
   select x,ord-1 into strict team,pos from jsonb_array_elements(s->'franchises') with ordinality t(x,ord) where x->>'id'=winner;
   team:=team||jsonb_build_object('remainingPurse',(team->>'remainingPurse')::bigint-sale,'squadCount',coalesce((team->>'squadCount')::int,0)+1);
   if use_card then
     if coalesce((team->>'rtmCardsLeft')::int,2)<1 then raise exception 'No cards left'; end if;
     team:=team||jsonb_build_object('rtmCardsLeft',coalesce((team->>'rtmCardsLeft')::int,2)-1);
   end if;
   s:=jsonb_set(s,array['franchises',pos::text],team);
   p:=p||jsonb_build_object('soldToFranchiseId',winner,'soldPrice',sale,'currentPrice',sale,'wasRtmUsed',use_card);
   if cfg->>'playTeamAnthem' is distinct from 'false' then
     select value into clip from jsonb_array_elements_text(('__CLIPS__'::jsonb)->winner)
       order by (value is not distinct from s#>>array['lastClip',winner]),random() limit 1;
     if clip is not null then s:=s||jsonb_build_object('lastClip',coalesce(s->'lastClip','{}')||jsonb_build_object(winner,clip)); end if;
   end if;
 end if;
 p:=p||jsonb_build_object('status',tag);
 s:=jsonb_set(s,array['players',idx::text],p);
 finish:=ms+1000*greatest(case when clip is null then 2 else 6 end,coalesce((cfg->>'openingDelaySeconds')::int,5));
 log:=jsonb_build_object('id',gen_random_uuid(),'type',tag,'timestamp',ms,'playerId',p->>'id','playerName',p->>'name',
 'description',concat(p->>'name',' ',tag,' ',team->>'name'),'franchiseId',winner,'franchiseName',team->>'name','amount',sale,'wasRtmUsed',use_card);
 update public.hd_rooms set state=s||jsonb_build_object('rtmState',null,'isTimerRunning',false,'timerExpiresAt',null,'timer',0,
 'eventLogs',jsonb_build_array(log)||coalesce(s->'eventLogs','[]'),
 'announcementOverlay',jsonb_build_object('id',log->>'id','type',tag,'startedAt',ms,'expiresAt',finish,'player',p,'franchise',team,'amount',sale,'anthemClip',clip)) where room_id=r;
end $$;

create function public.hd_tick() returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare rec record; ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
begin
 for rec in select room_id from public.hd_rooms where state->>'auctionStatus'='Live' and
   least((state->>'timerExpiresAt')::bigint,(state#>>'{rtmState,expiresAt}')::bigint,(state#>>'{announcementOverlay,expiresAt}')::bigint)<=ms for update skip locked loop
   begin perform public.hd_step(rec.room_id,'tick');
   exception when others then raise warning 'Room % could not advance (%).',rec.room_id,sqlstate; end;
 end loop;
 for rec in select m.* from public.hd_seats m where exists(select from public.hd_sessions t where t.room_id=m.room_id and t.user_id=m.user_id and until_at<=now()) for update skip locked loop
   delete from public.hd_sessions where room_id=rec.room_id and user_id=rec.user_id and until_at<=now();
   if not exists(select from public.hd_sessions where room_id=rec.room_id and user_id=rec.user_id) then
     insert into public.hd_visits(room_id,team,entered,at_ms) values(rec.room_id,coalesce(rec.franchise_id,''),false,ms);
   end if;
 end loop;
end $$;

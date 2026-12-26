-- Apply after role_security.sql. RLS restricts profiles, messages and watchlists.
begin;
grant select on public.psl_auction_rooms to anon, authenticated;
grant select on public.psl_user_roles, public.psl_private_team_state, public.psl_auction_owner_messages to authenticated;

create or replace function public.psl_owner_action(command jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  host boolean:=false; post boolean; actor_role text;
  room jsonb; cfg jsonb; pool jsonb; teams jsonb; offers jsonb; deal jsonb;
  me text; a text; b text; giving text[]; taking text[]; involved text[]; cash bigint:=0;
  op text:=command->>'op'; pid text:=command->>'player'; kind text:=command->>'kind';
  price bigint; pos int; item jsonb; team jsonb; tid text; xi jsonb;
  retained int; direct int; extra int; overseas int; spent bigint; old_spent bigint;
  purse bigint; bonus bigint; old_bonus bigint; squad int;
begin
  select role,franchise_id into actor_role,me from public.psl_user_roles where user_id=auth.uid();
  host:=coalesce(actor_role='admin',false);
  if host then
    if op not in ('sign','remove','offer') then raise exception 'Only owners can respond or set lineups'; end if;
    me:=command->>'actingTeam';
  elsif actor_role is distinct from 'team_owner' then
    raise exception 'Join the current auction first';
  end if;
  select state into room from public.psl_auction_rooms where room_id='psl12-main' for update;
  cfg:=room->'settings'; pool:=room->'players'; teams:=room->'franchises'; offers:=coalesce(room->'tradeOffers','[]');
  if me is null or not exists(select from jsonb_array_elements(teams) f where f->>'id'=me)
    or cfg->>'id' is distinct from command->>'room' then raise exception 'Join the current auction first'; end if;
  if op='lineup' then
    select x,ord-1 into team,pos from jsonb_array_elements(teams) with ordinality t(x,ord) where x->>'id'=me;
    if jsonb_typeof(command->'slots') is distinct from 'array' or jsonb_array_length(command->'slots')<>11
      or exists(select from jsonb_array_elements(command->'slots') v where jsonb_typeof(v)<>'string')
      then raise exception 'Choose eleven batting positions'; end if;
    select coalesce(jsonb_agg(id order by ord),'[]') into xi
      from jsonb_array_elements_text(command->'slots') with ordinality t(id,ord) where id<>'';
    if jsonb_array_length(xi)<>(select count(distinct p->>'id') from jsonb_array_elements(pool) p
        where p->>'soldToFranchiseId'=me and xi ? (p->>'id'))
      then raise exception 'Choose distinct players from your squad'; end if;
    if (command->>'captain' is not null and not xi ? (command->>'captain'))
      or (command->>'vice' is not null and not xi ? (command->>'vice'))
      or command->>'captain'=command->>'vice' then raise exception 'Choose distinct leaders from your lineup'; end if;
    team:=(team-array['captainId','viceCaptainId'])||jsonb_strip_nulls(jsonb_build_object(
      'xiSlots',command->'slots','playingXI',xi,'captainId',command->>'captain','viceCaptainId',command->>'vice'));
    room:=jsonb_set(room,array['franchises',pos::text],team);
    update public.psl_auction_rooms set state=room where room_id='psl12-main';
    return room;
  end if;
  post:=coalesce(room->>'auctionStatus'='Completed',false);
  if not (post and op in ('offer','accept','reject','cancel')) and coalesce(room->>'auctionStatus','') not in ('Draft','Configuration','Ready') then raise exception 'The auction has already started'; end if;
  a:=me;
  if op in ('sign','remove') then
    if not host and (cfg->>'signingsLocked')::boolean then raise exception 'Signings are locked'; end if;
    select x, ord-1 into item,pos from jsonb_array_elements(pool) with ordinality t(x,ord) where x->>'id'=pid;
    if item is null or not coalesce((item->>'status'='upcoming' and item->>'soldToFranchiseId' is null and op='sign')
       or (item->>'soldToFranchiseId'=me and item->>'status' in ('retained','direct_signing')),false)
       or coalesce((item->>'tradedIn')::boolean,false) then raise exception 'Player is unavailable'; end if;
    if exists(select from jsonb_array_elements(offers) o where o->>'status'='pending' and
      (pid in (o->>'offeredPlayerId',o->>'requestedPlayerId') or o->'offeredPlayerIds' ? pid or o->'requestedPlayerIds' ? pid)) then raise exception 'Resolve the pending trade first'; end if;
    if op='remove' then
      item:=(item-array['soldToFranchiseId','soldPrice','isRetained','isDirectSigning','additionalSigning']) ||
        jsonb_build_object('status','upcoming','currentPrice',item->'basePrice');
    else
      price:=case when kind='extra' then 0 else (command->>'price')::bigint end;
      if coalesce(kind,'') not in ('retained','direct','extra') or (kind<>'extra' and coalesce(price,0)<=0) then raise exception 'Invalid signing'; end if;
      if kind='retained' and item->>'previousFranchiseId' is distinct from me then
        raise exception 'Only players from your previous squad can be retained';
      end if;
      item:=item||jsonb_build_object('status',case when kind='retained' then 'retained' else 'direct_signing' end,
        'isRetained',kind='retained','isDirectSigning',kind<>'retained','additionalSigning',kind='extra',
        'soldPrice',price,'currentPrice',price,'soldToFranchiseId',me);
    end if;
    pool:=jsonb_set(pool,array[pos::text],item);
  elsif op in ('offer','accept','reject','cancel') then
    if (post and not coalesce((cfg->>'allowTradesAfterAuction')::boolean,false))
       or (not post and (cfg->>'allowTradesBeforeAuction')::boolean=false) then raise exception 'Trades are locked'; end if;
    if op='offer' then
      if command->>'replace' is not null then
        select ord-1 into pos from jsonb_array_elements(offers) with ordinality t(x,ord)
        where x->>'id'=command->>'replace' and x->>'fromFranchiseId'=me and x->>'status'='pending';
        if pos is null then raise exception 'Only the sender can change a pending offer'; end if;
        offers:=offers-pos;
      end if;
      giving:=case when command ? 'giveIds' then array(select jsonb_array_elements_text(command->'giveIds'))
        else array_remove(array[nullif(command->>'give','')],null) end;
      taking:=case when command ? 'takeIds' then array(select jsonb_array_elements_text(command->'takeIds'))
        else array_remove(array[nullif(command->>'take','')],null) end;
      deal:=jsonb_build_object('id',gen_random_uuid(),'createdAt',floor(extract(epoch from now())*1000),'status',case when host then 'approved_by_admin' else 'pending' end,'postAuction',post,
        'fromFranchiseId',me,'toFranchiseId',command->>'team','offeredPlayerId',giving[1],'requestedPlayerId',taking[1],
        'offeredPlayerIds',giving,'requestedPlayerIds',taking,'offeredCash',coalesce((command->>'cash')::bigint,0),
        'requestedCash',coalesce((command->>'requestedCash')::bigint,0));
      offers:=jsonb_build_array(deal)||offers;
    else
      select x,ord-1 into deal,pos from jsonb_array_elements(offers) with ordinality t(x,ord) where x->>'id'=command->>'id' and x->>'status'='pending';
      if deal is null or (op='accept' and post<>coalesce((deal->>'postAuction')::boolean,false)) or me is distinct from (case when op='cancel' then deal->>'fromFranchiseId' else deal->>'toFranchiseId' end)
        then raise exception 'Only the relevant owner can respond'; end if;
      offers:=jsonb_set(offers,array[pos::text,'status'],to_jsonb(case op when 'accept' then 'accepted' when 'cancel' then 'cancelled' else 'rejected' end));
    end if;
    a:=deal->>'fromFranchiseId'; b:=deal->>'toFranchiseId';
    giving:=case when deal ? 'offeredPlayerIds' then array(select jsonb_array_elements_text(deal->'offeredPlayerIds'))
      else array_remove(array[deal->>'offeredPlayerId'],null) end;
    taking:=case when deal ? 'requestedPlayerIds' then array(select jsonb_array_elements_text(deal->'requestedPlayerIds'))
      else array_remove(array[deal->>'requestedPlayerId'],null) end;
    involved:=giving||taking;
    cash:=coalesce((deal->>'offeredCash')::bigint,0);
    if op in ('offer','accept') then
      if cash<0 or coalesce((deal->>'requestedCash')::bigint,0)<0
        or (cash>0 and coalesce((deal->>'requestedCash')::bigint,0)>0)
        then raise exception 'Only one side may pay cash'; end if;
      cash:=cash-coalesce((deal->>'requestedCash')::bigint,0);
      if a=b or not exists(select from jsonb_array_elements(teams) f where f->>'id'=b)
        or (cardinality(giving)=0 and cash<=0) or (cardinality(taking)=0 and cash>=0)
        or cardinality(involved)<>(select count(distinct p->>'id') from jsonb_array_elements(pool) p
          where p->>'id'=any(involved) and
            (p->>'soldToFranchiseId'=case when p->>'id'=any(giving) then a else b end
             or (not post and p->>'soldToFranchiseId' is null and p->>'status'='upcoming'
               and p->>'previousFranchiseId'=case when p->>'id'=any(giving) then a else b end
               and (p->>'lastPSLPrice')::bigint>0)))
        then raise exception 'Check players and trade partner'; end if;
      if op='offer' and exists(select from jsonb_array_elements(offers) o where o->>'id'<>deal->>'id' and o->>'status'='pending'
        and (o->>'offeredPlayerId'=any(involved) or o->>'requestedPlayerId'=any(involved)
          or o->'offeredPlayerIds' ?| involved or o->'requestedPlayerIds' ?| involved))
        then raise exception 'A player is already in a pending trade'; end if;
      if host then op:='accept'; end if;
      if op='accept' then
        select jsonb_agg(case when x->>'id'=any(involved) then x||
          case when x->>'soldToFranchiseId' is null then jsonb_build_object(
            'status','retained','isRetained',true,'isDirectSigning',false,'additionalSigning',false,
            'soldPrice',x->'lastPSLPrice','currentPrice',x->'lastPSLPrice') else '{}'::jsonb end ||
          jsonb_build_object('tradedIn',true,'soldToFranchiseId',case when x->>'id'=any(taking) then a else b end) else x end order by ord)
          into pool from jsonb_array_elements(pool) with ordinality t(x,ord);
      end if;
    end if;
  else raise exception 'Unknown action'; end if;

  if op in ('sign','remove','accept') then
    for team,pos in select x,ord-1 from jsonb_array_elements(teams) with ordinality t(x,ord) where x->>'id' in (a,b) loop
      tid:=team->>'id';
      select count(*), count(*) filter(where p->>'status'='retained'),
        count(*) filter(where p->>'status'='direct_signing' and not coalesce((p->>'additionalSigning')::boolean,false)),
        count(*) filter(where (p->>'additionalSigning')::boolean),count(*) filter(where (p->>'isOverseas')::boolean),
        coalesce(sum((p->>'soldPrice')::bigint),0)
        into squad,retained,direct,extra,overseas,spent from jsonb_array_elements(pool) p where p->>'soldToFranchiseId'=tid;
      if retained>(case when (cfg->>'allowRetentions')::boolean=false then 0 else (cfg->>'maxRetentions')::int end)
        or extra>coalesce((cfg->>'maxAdditionalSignings')::int,0)
        or direct>(cfg->>'maxDirectForeignSignings')::int-coalesce((cfg->>'maxAdditionalSignings')::int,0)
        or (not post and squad>coalesce((cfg->>'maxSignings')::int,(cfg->>'maxRetentions')::int+(cfg->>'maxDirectForeignSignings')::int))
        or (post and squad<least((cfg->>'minSquadSize')::int,(team->>'squadCount')::int))
        or squad>(cfg->>'maxSquadSize')::int or overseas>coalesce((cfg->>'maxOverseasSquad')::int,7) then raise exception 'Signing or squad limit exceeded for %',tid; end if;
      bonus:=coalesce((cfg->>'directSigningBonus')::bigint,greatest(0,(cfg->>'maxQualifyingPurse')::bigint-(cfg->>'totalPursePerTeam')::bigint));
      select coalesce(sum((p->>'soldPrice')::bigint),0),case when bool_or(p->>'status'='direct_signing' and not coalesce((p->>'additionalSigning')::boolean,false)) then bonus else 0 end
        into old_spent,old_bonus from jsonb_array_elements(room->'players') p where p->>'soldToFranchiseId'=tid;
      if direct=0 then bonus:=0; end if;
      purse:=(team->>'remainingPurse')::bigint+old_spent-spent+bonus-old_bonus+(case when tid=a then -cash else cash end);
      if purse<greatest(0,(cfg->>'minSquadSize')::int-squad)*coalesce((cfg#>>'{basePrices,0,price}')::bigint,6000000) then raise exception 'Not enough budget for %',tid; end if;
      select coalesce(jsonb_agg(id order by ord),'[]') into xi from jsonb_array_elements_text(coalesce(team->'playingXI','[]')) with ordinality t(id,ord)
        where exists(select from jsonb_array_elements(pool) p where p->>'id'=id and p->>'soldToFranchiseId'=tid);
      if team ? 'xiSlots' then
        team:=jsonb_set(team,'{xiSlots}',(select jsonb_agg(case when xi ? id then id else '' end order by ord)
          from jsonb_array_elements_text(team->'xiSlots') with ordinality t(id,ord)));
      end if;
      team:=team||jsonb_build_object('remainingPurse',purse,'initialPurse',(cfg->>'totalPursePerTeam')::bigint+bonus,'squadCount',squad,'playingXI',xi);
      if not xi ? (team->>'captainId') then team:=team-'captainId'; end if;
      if not xi ? (team->>'viceCaptainId') then team:=team-'viceCaptainId'; end if;
      teams:=jsonb_set(teams,array[pos::text],team);
    end loop;
  end if;
  room:=room||jsonb_build_object('players',pool,'franchises',teams,'tradeOffers',offers);
  -- Mark only the validated write, never the general room-save RPC.
  if host then perform set_config('hammerdown.roster_write','validated',true); end if;
  update public.psl_auction_rooms set state=room where room_id='psl12-main';
  if host then perform set_config('hammerdown.roster_write','',true); end if;
  return room;
end $$;
revoke all on function public.psl_owner_action(jsonb) from public, anon;
grant execute on function public.psl_owner_action(jsonb) to authenticated;
-- The general room save RPC must not be a second path to make trades or signings.
create or replace function public.psl_check_roster_write() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 prior jsonb;
begin
 if not exists(select from public.psl_user_roles where user_id=auth.uid() and role='admin') then return new; end if;
 if current_setting('hammerdown.roster_write',true)='validated' then return new; end if;
 if tg_op='INSERT' then
   select state into prior from public.psl_auction_rooms where room_id=new.room_id;
 else prior:=old.state; end if;
 if prior#>>'{settings,id}' is distinct from new.state#>>'{settings,id}' then
   prior:=null;
 else
   if prior->>'auctionStatus' in ('Live','Paused','Completed') and
     (coalesce(prior#>>'{settings,signingsLocked}','false')<>coalesce(new.state#>>'{settings,signingsLocked}','false')
       or coalesce(prior#>>'{settings,allowTradesBeforeAuction}','true')<>coalesce(new.state#>>'{settings,allowTradesBeforeAuction}','true'))
   then raise exception 'Cannot change locks after the start'; end if;
 end if;
 if coalesce(prior->'tradeOffers','[]') is distinct from coalesce(new.state->'tradeOffers','[]')
   or (select jsonb_object_agg(p->>'id',jsonb_build_array(p->'status',p->'soldToFranchiseId',p->'soldPrice',p->'additionalSigning',p->'tradedIn'))
       from jsonb_array_elements(prior->'players') p where p->>'status' in ('retained','direct_signing'))
   is distinct from (select jsonb_object_agg(p->>'id',jsonb_build_array(p->'status',p->'soldToFranchiseId',p->'soldPrice',p->'additionalSigning',p->'tradedIn'))
       from jsonb_array_elements(new.state->'players') p where p->>'status' in ('retained','direct_signing'))
 then raise exception 'Only owners can change signings or trades'; end if;
 return new;
end $$;
create or replace trigger psl_check_roster_write before insert or update of state on public.psl_auction_rooms
for each row execute function public.psl_check_roster_write();
REVOKE EXECUTE ON FUNCTION public.psl_check_roster_write() FROM PUBLIC, anon, authenticated;
commit;

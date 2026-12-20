-- Disposable database, run after schema and role_security.
BEGIN;
INSERT INTO auth.users(id,email_confirmed_at)
SELECT ('10000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid, now() FROM generate_series(1,2) i;
INSERT INTO public.psl_user_roles(user_id,role,display_name,franchise_id) VALUES
('10000000-0000-0000-0000-000000000001','team_owner','One','iu'),
('10000000-0000-0000-0000-000000000002','team_owner','Two','kk');
DO $$
DECLARE
  s jsonb; lot text; p jsonb; result text; balance int;
BEGIN
  FOREACH result IN ARRAY ARRAY['match','decline','timeout'] LOOP
    DELETE FROM public.psl_auction_rooms;
    INSERT INTO public.psl_auction_rooms(room_id,state) VALUES ('psl12-main','{
      "auctionStatus":"Scheduled","currentPlayerIndex":0,"currentBids":[],
      "settings":{"defaultTimerSeconds":27,"scheduledStartTime":"2000-01-01T00:00:00Z","minSquadSize":1,
        "enableRTM":true,"reEnterUnsoldRule":"selected","timerResetSeconds":7},
      "players":[{"id":"p","name":"First","status":"upcoming","previousFranchiseId":"iu","basePrice":6000000},
        {"id":"r","status":"retained"},{"id":"z","name":"Last","status":"upcoming","basePrice":6000000}],
      "franchises":[{"id":"iu","name":"One","remainingPurse":10000000,"rtmCardsLeft":2},
        {"id":"kk","name":"Two","remainingPurse":10000000,"rtmCardsLeft":2}]}');
    PERFORM public.psl_tick();
    SELECT state INTO s FROM public.psl_auction_rooms;
    ASSERT s->>'auctionStatus'='Live' AND (s->>'timer')::int=27;
    lot := s->>'lotId';
    ASSERT lot IS NOT NULL;
    PERFORM set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
    p := jsonb_build_object('franchiseId','kk','playerId','p','amount',6000000,'lotId',lot);
    BEGIN
      PERFORM public.psl_team_action('bid',p-'lotId');
      RAISE EXCEPTION 'accepted stale bid';
    EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM LIKE '%not open%'; END;
    PERFORM public.psl_team_action('bid',p);
    UPDATE public.psl_auction_rooms SET state=jsonb_set(state,'{timerExpiresAt}','1');
    PERFORM public.psl_tick();
    PERFORM set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
    PERFORM public.psl_team_action('exercise',p||'{"franchiseId":"iu","stage":"prompt_rtm"}');
    PERFORM set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
    p := p||'{"stage":"awaiting_raise"}';
    BEGIN
      PERFORM public.psl_team_action('raise',p);
      RAISE EXCEPTION 'accepted equal raise';
    EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM LIKE '%increment%'; END;
    PERFORM public.psl_team_action('raise',p||'{"amount":6000001}');
    PERFORM set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
    IF result = 'timeout' THEN
      UPDATE public.psl_auction_rooms SET state=jsonb_set(state,'{rtmState,expiresAt}','1');
    ELSE
      PERFORM public.psl_team_action(result,p||'{"franchiseId":"iu","stage":"rtm_decision"}');
    END IF;
    PERFORM public.psl_tick();
    PERFORM public.psl_tick();
    SELECT state INTO s FROM public.psl_auction_rooms;
    ASSERT s->>'currentPlayerIndex'='2' AND s->>'lotId'<>lot;
    ASSERT s#>>'{players,0,soldPrice}'='6000001';
    ASSERT s#>>'{players,0,soldToFranchiseId}'=(CASE WHEN result='match' THEN 'iu' ELSE 'kk' END);
    ASSERT (s#>>'{franchises,0,rtmCardsLeft}')::int=2-(result='match')::int;
    SELECT sum((f->>'remainingPurse')::int) INTO balance FROM jsonb_array_elements(s->'franchises') f;
    ASSERT balance=13999999;
    UPDATE public.psl_auction_rooms SET state=jsonb_set(state,'{timerExpiresAt}','1');
    PERFORM public.psl_tick();
    PERFORM public.psl_team_action('nominate','{"franchiseId":"iu","playerId":"z","selected":true}');
    SELECT state INTO s FROM public.psl_auction_rooms;
    ASSERT s->>'auctionStatus'='Completed' AND s#>>'{nominations,iu,0}'='z';
  END LOOP;
END $$;
ROLLBACK;

-- Test the same purchase predicate used by bidding and both RTM decisions.
DO $$
DECLARE
  s jsonb := '{"players":[],"settings":{"minSquadSize":1,"maxSquadSize":1,"minUncappedU23Squad":1,"minEmerging":1,"maxOverseas":0}}';
  team jsonb := '{"id":"iu","remainingPurse":6000000}';
  player jsonb := '{"isUncapped":true,"isUnder23":true,"category":"Emerging"}';
BEGIN
  ASSERT public.psl_can_buy(s,team,player,6000000);
  ASSERT NOT public.psl_can_buy(s,team,player,6000001);
  ASSERT NOT public.psl_can_buy(s,team,player-'isUnder23',6000000);
  ASSERT NOT public.psl_can_buy(s,team,player-'category',6000000);
  ASSERT NOT public.psl_can_buy(s,team,player||'{"isOverseas":true}',6000000);
END $$;

-- Run only on an isolated test database after both migrations.
-- Everything, including the simulated Supabase users, is rolled back.
BEGIN;
INSERT INTO auth.users(id,email_confirmed_at,raw_user_meta_data)
SELECT ('00000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid, now(), '{"account_type":"auctioneer"}'
FROM generate_series(1,4) i;
-- Simulate an owner with a server-issued anonymous identity and no email.
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS is_anonymous boolean DEFAULT false;
UPDATE auth.users SET is_anonymous=true,email_confirmed_at=NULL
WHERE id='00000000-0000-0000-0000-000000000002';
INSERT INTO public.psl_user_roles(user_id,role,display_name)
VALUES ('00000000-0000-0000-0000-000000000001','admin','Test auctioneer');

CREATE FUNCTION pg_temp.denied(command TEXT, expected TEXT) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE command;
  EXCEPTION WHEN OTHERS THEN
    IF position(expected in SQLERRM) > 0 THEN RETURN; END IF;
    RAISE;
  END;
  RAISE EXCEPTION 'Expected rejection of %', command;
END;
$$;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DO $$ BEGIN
  ASSERT NOT public.psl_is_auctioneer(), 'Unapproved legacy admin must not have access';
  ASSERT (SELECT count(*) FROM public.psl_user_roles) = 0;
END $$;
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"iu"}')$q$,'participant required');
RESET ROLE;
UPDATE public.psl_user_roles SET auctioneer_approved = true WHERE user_id = auth.uid();

SET LOCAL ROLE anon;
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{}')$q$,'permission denied');
SELECT pg_temp.denied($q$SELECT * FROM public.psl_user_roles$q$,'permission denied');
SELECT pg_temp.denied($q$UPDATE public.psl_auction_rooms SET state='{}'$q$,'permission denied');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
DO $$ BEGIN
  ASSERT public.psl_my_role() IS NULL, 'Email confirmation must not grant a role';
  ASSERT to_regprocedure('public.psl_activate_confirmed_auctioneer(text)') IS NULL;
END $$;
SELECT pg_temp.denied($q$INSERT INTO public.psl_user_roles(user_id,role) VALUES(auth.uid(),'admin')$q$,'permission denied');
SELECT pg_temp.denied($q$SELECT public.psl_save_auction_state('psl12-main','{}',0)$q$,'Auctioneer access');
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{}')$q$,'participant required');
SELECT pg_temp.denied($q$SELECT public.psl_post_owner_message('hello')$q$,'participant access');

SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT public.psl_save_auction_state('psl12-main',jsonb_build_object(
  'settings','{"minSquadSize":16,"maxSquadSize":20}'::jsonb,
  'franchises','[{"id":"iu","name":"Islamabad","remainingPurse":150000000},{"id":"kk","name":"Karachi","remainingPurse":150000000}]'::jsonb,
  'players','[{"id":"p","name":"Test","status":"upcoming","basePrice":7000000},{"id":"k","soldToFranchiseId":"kk"}]'::jsonb ||
    (SELECT jsonb_agg(jsonb_build_object('id',i::text,'soldToFranchiseId','iu','isOverseas',i<=3,'isUnder23',i=4,'isUncapped',i=4)) FROM generate_series(1,11) i),
  'currentPlayerIndex',0,'currentBids','[]'::jsonb,'auctionStatus','Ready',
  'isTimerRunning',false,'adminUser','{"email":"private"}'::jsonb,
  'watchlists','[1]'::jsonb,'messages','[{"channel":"owners"}]'::jsonb),0);
INSERT INTO public.psl_profiles(source,name,country) VALUES('https://www.ipl.com/player/verified','Verified','Pakistan');
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"iu"}')$q$,'Franchise owner required');
SELECT set_config('test.iu' ,public.psl_issue_franchise_invite('iu'),true);
SELECT set_config('test.kk',public.psl_issue_franchise_invite('kk'),true);
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT pg_temp.denied($q$SELECT public.psl_claim_franchise(current_setting('test.iu'),'Owner','kk')$q$,'Invalid or expired');
SELECT public.psl_claim_franchise(current_setting('test.iu'),'Owner A','iu');
SELECT pg_temp.denied($q$INSERT INTO public.psl_profiles(source,name,country) VALUES('https://www.ipl.com/player/demo','Demo','Pakistan')$q$,'row-level security');
SELECT pg_temp.denied($q$SELECT public.psl_issue_franchise_invite('lq')$q$,'Auctioneer access');
SELECT pg_temp.denied($q$SELECT public.psl_save_auction_state('psl12-main','{}',2)$q$,'Auctioneer access');
SELECT pg_temp.denied($q$SELECT public.psl_save_my_watchlist('[{"franchiseId":"kk","playerId":"p"}]')$q$,'only your own');
SELECT public.psl_save_my_watchlist('[{"franchiseId":"iu","playerId":"p"}]');
SELECT public.psl_post_owner_message('Team chat');
SELECT public.psl_team_action('message','{"franchiseId":"iu","senderRole":"admin","text":"Public chat"}');
SELECT public.psl_team_action('lineup','{"franchiseId":"iu","playingXI":["1","2","3","4","5","6","7","8","9","10","11"],"captainId":"1"}');
SELECT pg_temp.denied($q$SELECT public.psl_team_action('lineup','{"franchiseId":"iu","playingXI":["1","2","3","4","5","6","7","8","9","10","k"]}')$q$,'Invalid playing XI');
SELECT public.psl_team_action('propose','{"franchiseId":"iu","toFranchiseId":"kk","offeredPlayerId":"1","requestedPlayerId":"k","offeredCash":123}');
SELECT set_config('test.trade',state->'tradeOffers'->0->>'id',true) FROM public.psl_auction_rooms;
SELECT pg_temp.denied($q$SELECT public.psl_team_action('accept',jsonb_build_object('franchiseId','iu','tradeId',current_setting('test.trade')))$q$,'not yours');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT pg_temp.denied($q$SELECT public.psl_claim_franchise(current_setting('test.iu'),'Owner B','iu')$q$,'Invalid or expired');
SELECT public.psl_claim_franchise(current_setting('test.kk'),'Owner B','kk');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM public.psl_private_team_state) = 0;
  ASSERT (SELECT count(*) FROM public.psl_user_roles) = 1;
END $$;
SELECT public.psl_team_action('accept',jsonb_build_object('franchiseId','kk','tradeId',current_setting('test.trade')));
SELECT pg_temp.denied($q$SELECT public.psl_team_action('admin_approve','{"franchiseId":"kk"}')$q$,'Unknown team action');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DO $$ DECLARE s jsonb; BEGIN
  SELECT state INTO s FROM public.psl_auction_rooms;
  ASSERT NOT (s ? 'adminUser' OR s ? 'watchlists');
  ASSERT s->'messages'->0->>'senderRole' = 'team_owner';
  ASSERT s->'tradeOffers'->0->>'status' = 'accepted';
  ASSERT s->'players'->1->>'soldToFranchiseId' = 'kk';
  ASSERT s->'franchises'->0->>'remainingPurse' = '150000000';
END $$;
SELECT pg_temp.denied($q$SELECT public.psl_save_auction_state('psl12-main',state,1) FROM public.psl_auction_rooms$q$,'Room changed');
SELECT public.psl_save_auction_state(room_id,state || jsonb_build_object('auctionStatus','Live','isTimerRunning',true,
  'timerExpiresAt',floor(extract(epoch FROM clock_timestamp())*1000)+30000),revision) FROM public.psl_auction_rooms;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"kk","playerId":"p","amount":7000000}')$q$,'Wrong franchise');
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"iu","playerId":"p","amount":145000000}')$q$,'Check bid');
SELECT public.psl_team_action('bid','{"franchiseId":"iu","playerId":"p","amount":7000000,"timerExpiresAt":0}');
SELECT pg_temp.denied($q$SELECT public.psl_team_action('out','{"franchiseId":"iu","playerId":"p"}')$q$,'Leading');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"kk","playerId":"p","amount":7100000}')$q$,'Check bid');
SELECT public.psl_team_action('skip','{"franchiseId":"kk","playerId":"p"}');
SELECT public.psl_team_action('bid','{"franchiseId":"kk","playerId":"p","amount":7250000}');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT public.psl_team_action('out','{"franchiseId":"iu","playerId":"p"}');
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"iu","playerId":"p","amount":7500000}')$q$,'withdrawn');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT public.psl_save_auction_state(room_id,state || jsonb_build_object('isTimerRunning',false,
  'rtmState',jsonb_build_object('playerId','p','originalFranchiseId','iu','highestBidderFranchiseId','kk',
  'stage','prompt_rtm','initialBidAmount',7250000,'expiresAt',floor(extract(epoch FROM clock_timestamp())*1000)+30000)),revision)
  FROM public.psl_auction_rooms;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT pg_temp.denied($q$SELECT public.psl_team_action('exercise','{"franchiseId":"kk","playerId":"p","stage":"prompt_rtm"}')$q$,'Original franchise');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT public.psl_team_action('exercise','{"franchiseId":"iu","playerId":"p","stage":"prompt_rtm"}');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT public.psl_team_action('raise','{"franchiseId":"kk","playerId":"p","stage":"awaiting_raise","amount":7500000}');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT public.psl_team_action('match','{"franchiseId":"iu","playerId":"p","stage":"rtm_decision"}');
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM public.psl_auction_owner_messages) = 0;
  ASSERT (SELECT count(*) FROM public.psl_auction_bids) = 2;
  ASSERT (SELECT state->'rtmState'->>'decision' FROM public.psl_auction_rooms) = 'match';
END $$;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT public.psl_save_auction_state(room_id,state || '{"rtmState":null,"isTimerRunning":true,"timerExpiresAt":1,"franchiseStatuses":{}}',revision)
  FROM public.psl_auction_rooms;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT pg_temp.denied($q$SELECT public.psl_team_action('bid','{"franchiseId":"iu","playerId":"p","amount":7500000}')$q$,'Bidding is closed');
SELECT pg_temp.denied($q$SELECT public.psl_delete_owner_message(gen_random_uuid())$q$,'Auctioneer access');
SELECT pg_temp.denied($q$UPDATE public.psl_auction_rooms SET state = '{}'$q$,'permission denied');
SELECT pg_temp.denied($q$SELECT * FROM public.psl_franchise_invites$q$,'permission denied');
ROLLBACK;

-- Apply after schema.sql. This migration removes anonymous write access and
-- establishes database backed auctioneer/team-owner identities.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.psl_user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'team_owner')),
  franchise_id TEXT,
  display_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((role = 'team_owner' AND franchise_id IS NOT NULL) OR (role = 'admin' AND franchise_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS psl_one_owner_per_franchise
  ON public.psl_user_roles(franchise_id) WHERE role = 'team_owner';
ALTER TABLE public.psl_user_roles ENABLE ROW LEVEL SECURITY;
-- Existing admins could self-register, so require one explicit approval on upgrade.
-- Preserve all accounts and ownership assignments. Re-running keeps the approvals.
ALTER TABLE public.psl_user_roles ADD COLUMN IF NOT EXISTS auctioneer_approved BOOLEAN NOT NULL DEFAULT false;

-- Only the project administrator assigns auctioneers. Remove both legacy
-- self-promotion paths, including when upgrading an existing installation.
DROP TRIGGER IF EXISTS psl_provision_confirmed_auctioneer ON auth.users;
DROP FUNCTION IF EXISTS public.psl_provision_confirmed_auctioneer();
DROP FUNCTION IF EXISTS public.psl_activate_confirmed_auctioneer(TEXT);
DROP FUNCTION IF EXISTS public.psl_save_auction_state(TEXT,JSONB);

ALTER TABLE public.psl_auction_rooms ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1;
CREATE OR REPLACE FUNCTION public.psl_room_revision()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS psl_room_revision ON public.psl_auction_rooms;
CREATE TRIGGER psl_room_revision BEFORE UPDATE ON public.psl_auction_rooms
FOR EACH ROW EXECUTE FUNCTION public.psl_room_revision();

CREATE OR REPLACE FUNCTION public.psl_my_role()
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ SELECT role FROM public.psl_user_roles WHERE user_id = auth.uid()
  AND (role = 'team_owner' OR auctioneer_approved) $$;

CREATE OR REPLACE FUNCTION public.psl_is_auctioneer()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ SELECT COALESCE(public.psl_my_role() = 'admin', FALSE) $$;

DROP POLICY IF EXISTS "Allow public read access to psl_auction_rooms" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "Allow public insert/update to psl_auction_rooms" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "Allow public read access to psl_auction_bids" ON public.psl_auction_bids;
DROP POLICY IF EXISTS "Allow public insert to psl_auction_bids" ON public.psl_auction_bids;
DROP POLICY IF EXISTS "Allow public read access to psl_auction_events" ON public.psl_auction_events;
DROP POLICY IF EXISTS "Allow public insert to psl_auction_events" ON public.psl_auction_events;

DROP POLICY IF EXISTS "psl rooms public read" ON public.psl_auction_rooms;
CREATE POLICY "psl rooms public read" ON public.psl_auction_rooms FOR SELECT USING (true);
DROP POLICY IF EXISTS "psl rooms auctioneer write" ON public.psl_auction_rooms;
-- Remove private strategy/chat data written by earlier permissive versions.
UPDATE public.psl_auction_rooms r
SET state = jsonb_set(
  r.state - 'adminUser' - 'watchlists',
  '{messages}',
  coalesce((SELECT jsonb_agg(m.value ORDER BY m.ord)
    FROM jsonb_array_elements(coalesce(r.state->'messages','[]'::jsonb)) WITH ORDINALITY m(value,ord)
    WHERE m.value->>'channel' = 'spectators'), '[]'::jsonb),
  true
);

DROP POLICY IF EXISTS "psl bids public read" ON public.psl_auction_bids;
CREATE POLICY "psl bids public read" ON public.psl_auction_bids FOR SELECT USING (true);
DROP POLICY IF EXISTS "psl bids auctioneer insert" ON public.psl_auction_bids;


DROP POLICY IF EXISTS "psl events public read" ON public.psl_auction_events;
CREATE POLICY "psl events public read" ON public.psl_auction_events FOR SELECT USING (true);
DROP POLICY IF EXISTS "psl events auctioneer insert" ON public.psl_auction_events;


DROP POLICY IF EXISTS "psl roles own read" ON public.psl_user_roles;
CREATE POLICY "psl roles own read" ON public.psl_user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid() AND (role = 'team_owner' OR auctioneer_approved));

CREATE TABLE IF NOT EXISTS public.psl_franchise_invites (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  franchise_id TEXT NOT NULL UNIQUE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.psl_franchise_invites ENABLE ROW LEVEL SECURITY;

-- Private owner planning data is isolated by franchise and never exposed in
-- the public auction-room JSON document.
CREATE TABLE IF NOT EXISTS public.psl_private_team_state (
  franchise_id TEXT PRIMARY KEY,
  watchlists JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.psl_private_team_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "psl private team state read" ON public.psl_private_team_state;
CREATE POLICY "psl private team state read" ON public.psl_private_team_state
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.psl_user_roles r WHERE r.user_id = auth.uid()
        AND r.role = 'team_owner' AND r.franchise_id = psl_private_team_state.franchise_id
    )
  );

CREATE TABLE IF NOT EXISTS public.psl_auction_owner_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('admin','team_owner')),
  franchise_id TEXT,
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.psl_auction_owner_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "psl owner messages read" ON public.psl_auction_owner_messages;
CREATE POLICY "psl owner messages read" ON public.psl_auction_owner_messages
  FOR SELECT TO authenticated USING (public.psl_my_role() IN ('admin','team_owner'));

CREATE OR REPLACE FUNCTION public.psl_save_my_watchlist(p_watchlist JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_team TEXT;
BEGIN
  SELECT franchise_id INTO v_team FROM public.psl_user_roles WHERE user_id = auth.uid() AND role = 'team_owner';
  IF v_team IS NULL THEN RAISE EXCEPTION 'Team owner access required'; END IF;
  IF jsonb_typeof(p_watchlist) IS DISTINCT FROM 'array' OR jsonb_array_length(p_watchlist) > 1000 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_watchlist) x
    WHERE x->>'franchiseId' IS DISTINCT FROM v_team OR nullif(x->>'playerId','') IS NULL
  ) THEN RAISE EXCEPTION 'Watchlist must contain only your own franchise entries'; END IF;
  INSERT INTO public.psl_private_team_state(franchise_id,watchlists) VALUES(v_team,p_watchlist)
  ON CONFLICT(franchise_id) DO UPDATE SET watchlists = EXCLUDED.watchlists, updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_post_owner_message(p_message TEXT)
RETURNS public.psl_auction_owner_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE v_role TEXT := public.psl_my_role(); v_team TEXT; v_name TEXT; v_row public.psl_auction_owner_messages%ROWTYPE;
BEGIN
  IF v_role IS NULL OR v_role NOT IN ('admin','team_owner') THEN RAISE EXCEPTION 'Auction participant access required'; END IF;
  SELECT franchise_id, display_name INTO v_team, v_name FROM public.psl_user_roles WHERE user_id = auth.uid();
  IF length(trim(coalesce(p_message,''))) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Message must be 1 to 500 characters'; END IF;
  INSERT INTO public.psl_auction_owner_messages(sender_id,sender_role,franchise_id,sender_name,message)
    VALUES(auth.uid(),v_role,v_team,trim(v_name),trim(p_message)) RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_delete_owner_message(p_message_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NOT public.psl_is_auctioneer() THEN RAISE EXCEPTION 'Auctioneer access required'; END IF;
  DELETE FROM public.psl_auction_owner_messages WHERE id = p_message_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_issue_franchise_invite(p_franchise_id TEXT, p_hours INTEGER DEFAULT 72)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, extensions, public, pg_temp
AS $$
DECLARE v_code TEXT; v_user UUID := auth.uid();
BEGIN
  IF NOT public.psl_is_auctioneer() THEN RAISE EXCEPTION 'Auctioneer access required'; END IF;
  IF p_franchise_id IS NULL OR p_franchise_id NOT IN ('iu','kk','lq','pz','qg','raw','ms','hhk') THEN RAISE EXCEPTION 'Unknown franchise'; END IF;
  IF EXISTS (SELECT FROM public.psl_user_roles WHERE franchise_id = p_franchise_id) THEN
    RAISE EXCEPTION 'This franchise already has an owner';
  END IF;
  v_code := upper(encode(gen_random_bytes(18), 'hex'));
  INSERT INTO public.psl_franchise_invites(franchise_id, code_hash, expires_at, created_by)
  VALUES (p_franchise_id, crypt(v_code, gen_salt('bf')), NOW() + make_interval(hours => greatest(1, least(p_hours, 168))), v_user)
  ON CONFLICT (franchise_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
    used_at = NULL, created_by = EXCLUDED.created_by, created_at = NOW();
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_claim_franchise(p_code TEXT, p_display_name TEXT, p_franchise_id TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, extensions, public, pg_temp
AS $$
DECLARE v_invite public.psl_franchise_invites%ROWTYPE; v_user UUID := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before claiming a franchise'; END IF;
  IF NOT EXISTS (SELECT FROM auth.users WHERE id = v_user AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Confirm your email first';
  END IF;
  IF length(trim(coalesce(p_display_name, ''))) NOT BETWEEN 2 AND 60 THEN RAISE EXCEPTION 'Enter your name'; END IF;
  IF EXISTS (SELECT 1 FROM public.psl_user_roles WHERE user_id = v_user) THEN RAISE EXCEPTION 'This account already has a role'; END IF;
  IF upper(trim(coalesce(p_code,''))) !~ '^[A-F0-9]{36}$' THEN RAISE EXCEPTION 'Invalid invitation'; END IF;
  SELECT * INTO v_invite FROM public.psl_franchise_invites
    WHERE franchise_id = p_franchise_id AND used_at IS NULL AND expires_at > NOW()
      AND EXISTS (SELECT FROM public.psl_user_roles r WHERE r.user_id = created_by AND r.role = 'admin' AND r.auctioneer_approved)
      AND code_hash = crypt(upper(trim(p_code)), code_hash)
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or expired franchise invitation'; END IF;
  IF EXISTS (SELECT FROM public.psl_user_roles WHERE franchise_id = p_franchise_id) THEN
    RAISE EXCEPTION 'This franchise already has an owner';
  END IF;
  INSERT INTO public.psl_user_roles(user_id, role, franchise_id, display_name)
    VALUES (v_user, 'team_owner', v_invite.franchise_id, trim(p_display_name));
  UPDATE public.psl_franchise_invites SET used_at = NOW() WHERE id = v_invite.id;
  UPDATE public.psl_auction_rooms r SET state = jsonb_set(
    r.state,
    '{franchises}',
    coalesce((SELECT jsonb_agg(CASE WHEN f.value->>'id' = v_invite.franchise_id
      THEN f.value || jsonb_build_object('isClaimed',true,'ownerName',trim(p_display_name))
      ELSE f.value END ORDER BY f.ord)
      FROM jsonb_array_elements(coalesce(r.state->'franchises','[]'::jsonb)) WITH ORDINALITY f(value,ord)), '[]'::jsonb),
    true
  ) WHERE r.room_id = 'psl12-main';
  RETURN v_invite.franchise_id;
END;
$$;

-- Keep the room public and read-only. Writes go through the RPCs below.
REVOKE ALL ON public.psl_user_roles, public.psl_franchise_invites,
  public.psl_private_team_state, public.psl_auction_owner_messages,
  public.psl_auction_rooms, public.psl_auction_bids, public.psl_auction_events
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.psl_auction_rooms, public.psl_auction_bids, public.psl_auction_events TO anon, authenticated;
GRANT SELECT ON public.psl_user_roles, public.psl_private_team_state, public.psl_auction_owner_messages TO authenticated;

-- A stale auctioneer tab must never overwrite an accepted team action.
CREATE OR REPLACE FUNCTION public.psl_save_auction_state(p_room_id TEXT, p_state JSONB, p_revision BIGINT)
RETURNS public.psl_auction_rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE room public.psl_auction_rooms%ROWTYPE;
BEGIN
  IF NOT public.psl_is_auctioneer() OR p_room_id IS DISTINCT FROM 'psl12-main' THEN
    RAISE EXCEPTION 'Auctioneer access required';
  END IF;
  p_state := (p_state - 'adminUser' - 'watchlists') || jsonb_build_object(
    'messages', coalesce((SELECT jsonb_agg(m ORDER BY ord)
      FROM jsonb_array_elements(p_state->'messages') WITH ORDINALITY AS a(m,ord)
      WHERE m->>'channel' = 'spectators'), '[]'),
    'franchises', (SELECT jsonb_agg((f - 'claimedByUserId') || jsonb_build_object(
      'isClaimed', r.user_id IS NOT NULL, 'ownerName', coalesce(r.display_name, '')) ORDER BY ord)
      FROM jsonb_array_elements(p_state->'franchises') WITH ORDINALITY AS a(f,ord)
      LEFT JOIN public.psl_user_roles r ON r.franchise_id = f->>'id')
  );
  IF p_revision = 0 THEN
    INSERT INTO public.psl_auction_rooms(room_id,state) VALUES (p_room_id,p_state)
      ON CONFLICT DO NOTHING RETURNING * INTO room;
  ELSE
    UPDATE public.psl_auction_rooms SET state = p_state
      WHERE room_id = p_room_id AND revision = p_revision RETURNING * INTO room;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Room changed. Check the latest state and retry.'; END IF;
  RETURN room;
END;
$$;

REVOKE ALL ON FUNCTION public.psl_issue_franchise_invite(TEXT,INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_issue_franchise_invite(TEXT,INTEGER) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_claim_franchise(TEXT,TEXT,TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_claim_franchise(TEXT,TEXT,TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_save_auction_state(TEXT,JSONB,BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_save_auction_state(TEXT,JSONB,BIGINT) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_save_my_watchlist(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_save_my_watchlist(JSONB) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_post_owner_message(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_post_owner_message(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_delete_owner_message(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_delete_owner_message(UUID) TO authenticated;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.psl_private_team_state;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.psl_auction_owner_messages;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- A team submits one intent. The database supplies identities, timestamps,
-- history and timer changes from the locked room, never a client snapshot.
CREATE OR REPLACE FUNCTION public.psl_team_action(p_action TEXT, p_data JSONB)
RETURNS public.psl_auction_rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor public.psl_user_roles%ROWTYPE;
  room public.psl_auction_rooms%ROWTYPE;
  s JSONB; team JSONB; team_id TEXT; player JSONB; rules JSONB;
  last_bid JSONB; price NUMERIC; minimum NUMERIC; deadline BIGINT;
  squad_size INT; overseas INT; juniors INT; now_ms BIGINT;
  rtm JSONB; offer JSONB; idx INT; next_status TEXT; entry JSONB;
  event_id TEXT := gen_random_uuid()::text;
BEGIN
  SELECT * INTO actor FROM public.psl_user_roles WHERE user_id = auth.uid() AND role = public.psl_my_role();
  IF NOT FOUND THEN RAISE EXCEPTION 'Auction participant required'; END IF;
  -- The auctioneer can operate the existing simulator. Owners cannot choose a team.
  team_id := coalesce(actor.franchise_id, p_data->>'franchiseId');
  IF team_id IS NULL OR team_id IS DISTINCT FROM p_data->>'franchiseId' THEN RAISE EXCEPTION 'Wrong franchise'; END IF;
  SELECT * INTO room FROM public.psl_auction_rooms WHERE room_id = 'psl12-main' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wait for the auctioneer to initialize the room'; END IF;
  s := room.state;
  now_ms := floor(extract(epoch FROM clock_timestamp()) * 1000);
  player := s->'players'->(s->>'currentPlayerIndex')::int;
  rules := s->'settings';
  rtm := nullif(s->'rtmState','null');
  SELECT f INTO team FROM jsonb_array_elements(s->'franchises') f WHERE f->>'id' = team_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid franchise'; END IF;

  IF p_action IN ('bid','skip','out','exercise','raise','match','decline') THEN
    IF s->>'auctionStatus' IS DISTINCT FROM 'Live' OR player->>'status' IS DISTINCT FROM 'upcoming'
       OR player->>'id' IS NULL OR player->>'id' IS DISTINCT FROM p_data->>'playerId'
    THEN RAISE EXCEPTION 'This player is not open for bidding'; END IF;
    last_bid := s->'currentBids'->-1;
    IF p_action IN ('bid','skip','out') THEN
      deadline := (s->>'timerExpiresAt')::bigint;
      IF rtm IS NOT NULL OR s->'isTimerRunning' IS DISTINCT FROM 'true'::jsonb OR coalesce(deadline,0) <= now_ms
        THEN RAISE EXCEPTION 'Bidding is closed'; END IF;
      IF last_bid->>'franchiseId' = team_id OR s->'franchiseStatuses'->>team_id = 'out'
        THEN RAISE EXCEPTION 'Leading or withdrawn team cannot act'; END IF;
    ELSE
      IF rtm IS NULL OR rtm->>'playerId' IS DISTINCT FROM player->>'id' OR rtm ? 'decision'
         OR coalesce((rtm->>'expiresAt')::bigint,0) <= now_ms
         OR rtm->>'stage' IS DISTINCT FROM p_data->>'stage'
        THEN RAISE EXCEPTION 'RTM decision closed'; END IF;
      IF p_action = 'raise' THEN
        IF rtm->>'stage' IS DISTINCT FROM 'awaiting_raise' OR rtm->>'highestBidderFranchiseId' IS DISTINCT FROM team_id
          THEN RAISE EXCEPTION 'Highest bidder required'; END IF;
      ELSIF rtm->>'originalFranchiseId' IS DISTINCT FROM team_id
        OR (p_action = 'exercise' AND rtm->>'stage' IS DISTINCT FROM 'prompt_rtm')
        OR (p_action = 'match' AND rtm->>'stage' IS DISTINCT FROM 'rtm_decision')
        OR (p_action = 'decline' AND rtm->>'stage' NOT IN ('prompt_rtm','rtm_decision'))
        OR coalesce((team->>'rtmCardsLeft')::int,2) < 1
        THEN RAISE EXCEPTION 'Original franchise decision required'; END IF;
    END IF;

    IF p_action NOT IN ('skip','out','decline') THEN
      price := CASE p_action WHEN 'match' THEN (rtm->>'revisedBidAmount')::numeric
        WHEN 'exercise' THEN (rtm->>'initialBidAmount')::numeric ELSE (p_data->>'amount')::numeric END;
      minimum := (last_bid->>'amount')::numeric;
      minimum := CASE WHEN minimum IS NULL THEN (player->>'basePrice')::numeric
        WHEN p_action IN ('match','exercise') THEN minimum
        ELSE minimum + CASE WHEN minimum < 11000000 THEN 250000 WHEN minimum < 22000000 THEN 500000
          WHEN minimum < 42000000 THEN 1000000 ELSE 1500000 END END;
      SELECT count(*), count(*) FILTER (WHERE p->'isOverseas' = 'true')
        INTO squad_size, overseas FROM jsonb_array_elements(s->'players') p WHERE p->>'soldToFranchiseId' = team_id;
      IF price IS NULL OR price <= 0 OR price <> trunc(price) OR minimum IS NULL OR price < minimum
        OR price > coalesce((team->>'remainingPurse')::numeric,0) -
          greatest(0,coalesce((rules->>'minSquadSize')::int,16)-squad_size-1)*6000000
        OR squad_size >= coalesce((rules->>'maxSquadSize')::int,20)
        OR (player->'isOverseas' = 'true' AND overseas >= (CASE WHEN squad_size < 17 THEN 5 WHEN squad_size < 19 THEN 6 ELSE 7 END))
        THEN RAISE EXCEPTION 'Check bid increment, remaining purse and squad limits'; END IF;
    END IF;

    IF p_action = 'bid' THEN
      deadline := greatest(deadline,now_ms + 10000);
      INSERT INTO public.psl_auction_bids(id,room_id,franchise_id,franchise_name,player_id,amount)
        VALUES(event_id,room.room_id,team_id,team->>'name',player->>'id',price);
      s := s || jsonb_build_object('currentBids', coalesce(s->'currentBids','[]') || jsonb_build_array(
        jsonb_build_object('id',event_id,'timestamp',now_ms,'franchiseId',team_id,'franchiseName',team->>'name',
          'playerId',player->>'id','amount',price)), 'timerExpiresAt',deadline,'timer',ceil((deadline-now_ms)/1000.0));
    END IF;
    IF p_action IN ('bid','skip','out') THEN
      s := jsonb_set(s,'{franchiseStatuses}',coalesce(s->'franchiseStatuses','{}') ||
        jsonb_build_object(team_id, CASE p_action WHEN 'bid' THEN 'active' WHEN 'skip' THEN 'skipped' ELSE 'out' END));
    ELSE
      -- Only the auctioneer's existing sale engine settles the final decision.
      rtm := rtm || CASE p_action
        WHEN 'exercise' THEN jsonb_build_object('stage','awaiting_raise','expiresAt',now_ms+30000)
        WHEN 'raise' THEN jsonb_build_object('stage','rtm_decision','revisedBidAmount',price,'expiresAt',now_ms+30000)
        ELSE jsonb_build_object('decision',p_action) END;
      s := jsonb_set(s,'{rtmState}',rtm);
    END IF;
    entry := jsonb_strip_nulls(jsonb_build_object('id',event_id,'timestamp',now_ms,
      'type',CASE WHEN p_action IN ('bid','skip','out') THEN p_action ELSE 'rtm' END,
      'playerId',player->>'id','playerName',player->>'name','franchiseId',team_id,'franchiseName',team->>'name',
      'amount',price,'description',concat(team->>'name',' · ',p_action,' · ',player->>'name',
        CASE WHEN price IS NOT NULL THEN concat(' · PKR ',price) END)));
    s := jsonb_set(s,'{eventLogs}',(jsonb_build_array(entry) || coalesce(s->'eventLogs','[]')) - 200);

  ELSIF p_action = 'lineup' THEN
    SELECT count(DISTINCT p->>'id'), count(*) FILTER (WHERE p->'isOverseas' = 'true'),
      count(*) FILTER (WHERE p->'isUnder23' = 'true' AND p->'isUncapped' = 'true')
      INTO squad_size, overseas, juniors FROM jsonb_array_elements(s->'players') p
      WHERE p->>'soldToFranchiseId' = team_id AND (p_data->'playingXI') ? (p->>'id');
    IF jsonb_array_length(p_data->'playingXI') IS DISTINCT FROM 11 OR squad_size <> 11
      OR overseas NOT BETWEEN coalesce((rules->>'minOverseasPlayingXI')::int,3) AND coalesce((rules->>'maxOverseasPlayingXI')::int,4)
      OR juniors < coalesce((rules->>'minUncappedU23PlayingXI')::int,1)
      OR (p_data->>'captainId' = p_data->>'viceCaptainId')
      OR NOT ((p_data->'playingXI') ? (p_data->>'captainId'))
      OR NOT ((p_data->'playingXI') ? (p_data->>'viceCaptainId'))
      THEN RAISE EXCEPTION 'Invalid playing XI or captain selection'; END IF;
    s := jsonb_set(s,'{franchises}',(SELECT jsonb_agg(CASE WHEN f->>'id' = team_id THEN
      (f - 'captainId' - 'viceCaptainId') || jsonb_strip_nulls(jsonb_build_object(
        'playingXI',p_data->'playingXI','captainId',p_data->>'captainId','viceCaptainId',p_data->>'viceCaptainId'))
      ELSE f END ORDER BY ord) FROM jsonb_array_elements(s->'franchises') WITH ORDINALITY a(f,ord)));

  ELSIF p_action = 'message' THEN
    IF length(trim(coalesce(p_data->>'text',''))) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Invalid message'; END IF;
    s := jsonb_set(s,'{messages}',coalesce(s->'messages','[]') || jsonb_build_array(jsonb_build_object(
      'id',event_id,'timestamp',now_ms,'senderId',team_id,'senderName',actor.display_name,'senderRole',actor.role,
      'franchiseId',team_id,'franchiseName',team->>'name','channel','spectators','text',trim(p_data->>'text'))));

  ELSIF p_action IN ('propose','accept','reject','cancel') THEN
    IF actor.role <> 'team_owner' OR (p_action IN ('propose','accept') AND NOT CASE s->>'auctionStatus'
      WHEN 'Completed' THEN coalesce((rules->>'allowTradesAfterAuction')::boolean,true)
      WHEN 'Live' THEN false WHEN 'Paused' THEN false ELSE coalesce((rules->>'allowTradesBeforeAuction')::boolean,true) END)
      THEN RAISE EXCEPTION 'Trade window closed'; END IF;
    IF p_action = 'propose' THEN
      price := coalesce((p_data->>'offeredCash')::numeric,0);
      IF team_id = p_data->>'toFranchiseId' OR price < 0 OR price <> trunc(price) OR price > (team->>'remainingPurse')::numeric
        OR NOT EXISTS (SELECT FROM jsonb_array_elements(s->'players') p WHERE p->>'id' = p_data->>'offeredPlayerId' AND p->>'soldToFranchiseId' = team_id)
        OR NOT EXISTS (SELECT FROM jsonb_array_elements(s->'players') p WHERE p->>'id' = p_data->>'requestedPlayerId' AND p->>'soldToFranchiseId' = p_data->>'toFranchiseId')
        THEN RAISE EXCEPTION 'Check players and cash in this offer'; END IF;
      offer := jsonb_build_object('id',event_id,'createdAt',now_ms,'status','pending','fromFranchiseId',team_id,
        'toFranchiseId',p_data->>'toFranchiseId','offeredPlayerId',p_data->>'offeredPlayerId',
        'requestedPlayerId',p_data->>'requestedPlayerId','offeredCash',price,'notes',left(coalesce(p_data->>'notes',''),300));
      s := jsonb_set(s,'{tradeOffers}',jsonb_build_array(offer) || coalesce(s->'tradeOffers','[]'));
    ELSE
      SELECT t, ord-1 INTO offer, idx FROM jsonb_array_elements(s->'tradeOffers') WITH ORDINALITY a(t,ord)
        WHERE t->>'id' = p_data->>'tradeId';
      IF offer->>'status' IS DISTINCT FROM 'pending' OR team_id IS DISTINCT FROM
        (CASE WHEN p_action = 'cancel' THEN offer->>'fromFranchiseId' ELSE offer->>'toFranchiseId' END)
        THEN RAISE EXCEPTION 'This offer is not yours to change'; END IF;
      next_status := CASE p_action WHEN 'accept' THEN 'accepted' WHEN 'reject' THEN 'rejected' ELSE 'cancelled' END;
      s := jsonb_set(s,ARRAY['tradeOffers',idx::text,'status'],to_jsonb(next_status));
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown team action';
  END IF;

  UPDATE public.psl_auction_rooms SET state = s WHERE room_id = room.room_id RETURNING * INTO room;
  RETURN room;
END;
$$;

REVOKE ALL ON FUNCTION public.psl_team_action(TEXT,JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_team_action(TEXT,JSONB) TO authenticated;
COMMIT;

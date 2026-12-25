-- Apply after schema.sql. This migration removes anonymous write access and
-- establishes database backed auctioneer/team-owner identities.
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

-- Auctioneer self-signup is activated only after Supabase confirms the email.
-- The account_type marker is supplied at signup; later user-metadata edits do
-- not fire this trigger and cannot promote an existing spectator/owner account.
CREATE OR REPLACE FUNCTION public.psl_provision_confirmed_auctioneer()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND NEW.raw_user_meta_data->>'account_type' = 'auctioneer' THEN
    INSERT INTO public.psl_user_roles(user_id, role, franchise_id, display_name)
    VALUES (
      NEW.id,
      'admin',
      NULL,
      coalesce(nullif(trim(NEW.raw_user_meta_data->>'display_name'), ''), 'Auctioneer')
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS psl_provision_confirmed_auctioneer ON auth.users;
CREATE TRIGGER psl_provision_confirmed_auctioneer
AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.psl_provision_confirmed_auctioneer();

-- Also activate a confirmed account on its first Auctioneer sign-in. This
-- supports accounts created before the confirmation trigger was installed.
CREATE OR REPLACE FUNCTION public.psl_activate_confirmed_auctioneer(p_display_name TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_email_confirmed TIMESTAMPTZ;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before activating Auctioneer access'; END IF;
  SELECT email_confirmed_at INTO v_email_confirmed FROM auth.users WHERE id = v_user;
  IF v_email_confirmed IS NULL THEN RAISE EXCEPTION 'Confirm your email before signing in'; END IF;

  INSERT INTO public.psl_user_roles(user_id, role, franchise_id, display_name)
    VALUES(v_user, 'admin', NULL, coalesce(nullif(trim(p_display_name), ''), 'Auctioneer'))
    ON CONFLICT (user_id) DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM public.psl_user_roles WHERE user_id = v_user AND role = 'admin') THEN
    RAISE EXCEPTION 'This account is already linked to a different role';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_my_role()
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT role FROM public.psl_user_roles WHERE user_id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.psl_is_auctioneer()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(public.psl_my_role() = 'admin', FALSE) $$;
REVOKE EXECUTE ON FUNCTION public.psl_my_role(), public.psl_is_auctioneer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_my_role(), public.psl_is_auctioneer() TO authenticated;

DROP POLICY IF EXISTS "Allow public read access to psl_auction_rooms" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "Allow public insert/update to psl_auction_rooms" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "Allow public read access to psl_auction_bids" ON public.psl_auction_bids;
DROP POLICY IF EXISTS "Allow public insert to psl_auction_bids" ON public.psl_auction_bids;
DROP POLICY IF EXISTS "Allow public read access to psl_auction_events" ON public.psl_auction_events;
DROP POLICY IF EXISTS "Allow public insert to psl_auction_events" ON public.psl_auction_events;

DROP POLICY IF EXISTS "psl rooms public read" ON public.psl_auction_rooms;
CREATE POLICY "psl rooms public read" ON public.psl_auction_rooms FOR SELECT USING (true);
DROP POLICY IF EXISTS "psl rooms auctioneer write" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "psl rooms auctioneer insert" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "psl rooms auctioneer update" ON public.psl_auction_rooms;
DROP POLICY IF EXISTS "psl rooms auctioneer delete" ON public.psl_auction_rooms;
CREATE POLICY "psl rooms auctioneer insert" ON public.psl_auction_rooms
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.psl_is_auctioneer()));
CREATE POLICY "psl rooms auctioneer update" ON public.psl_auction_rooms
  FOR UPDATE TO authenticated USING ((SELECT public.psl_is_auctioneer())) WITH CHECK ((SELECT public.psl_is_auctioneer()));
CREATE POLICY "psl rooms auctioneer delete" ON public.psl_auction_rooms
  FOR DELETE TO authenticated USING ((SELECT public.psl_is_auctioneer()));

-- Remove private strategy/chat data written by earlier permissive versions.
UPDATE public.psl_auction_rooms r
SET state = jsonb_set(
  jsonb_set(r.state, '{watchlists}', '[]'::jsonb, true),
  '{messages}',
  coalesce((SELECT jsonb_agg(m.value ORDER BY m.ord)
    FROM jsonb_array_elements(coalesce(r.state->'messages','[]'::jsonb)) WITH ORDINALITY m(value,ord)
    WHERE m.value->>'channel' = 'spectators'), '[]'::jsonb),
  true
);

DROP POLICY IF EXISTS "psl bids public read" ON public.psl_auction_bids;
CREATE POLICY "psl bids public read" ON public.psl_auction_bids FOR SELECT USING (true);
DROP POLICY IF EXISTS "psl bids auctioneer insert" ON public.psl_auction_bids;
CREATE POLICY "psl bids auctioneer insert" ON public.psl_auction_bids
  FOR INSERT TO authenticated WITH CHECK (public.psl_is_auctioneer());

DROP POLICY IF EXISTS "psl events public read" ON public.psl_auction_events;
CREATE POLICY "psl events public read" ON public.psl_auction_events FOR SELECT USING (true);
DROP POLICY IF EXISTS "psl events auctioneer insert" ON public.psl_auction_events;
CREATE POLICY "psl events auctioneer insert" ON public.psl_auction_events
  FOR INSERT TO authenticated WITH CHECK (public.psl_is_auctioneer());

DROP POLICY IF EXISTS "psl roles own read" ON public.psl_user_roles;
CREATE POLICY "psl roles own read" ON public.psl_user_roles
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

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
    (SELECT public.psl_is_auctioneer()) OR EXISTS (
      SELECT 1 FROM public.psl_user_roles r WHERE r.user_id = (SELECT auth.uid())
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
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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
RETURNS public.psl_auction_owner_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_role TEXT := public.psl_my_role(); v_team TEXT; v_name TEXT; v_row public.psl_auction_owner_messages%ROWTYPE;
BEGIN
  IF v_role NOT IN ('admin','team_owner') THEN RAISE EXCEPTION 'Auction participant access required'; END IF;
  SELECT franchise_id, display_name INTO v_team, v_name FROM public.psl_user_roles WHERE user_id = auth.uid();
  IF length(trim(coalesce(p_message,''))) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Message must be 1 to 500 characters'; END IF;
  INSERT INTO public.psl_auction_owner_messages(sender_id,sender_role,franchise_id,sender_name,message)
    VALUES(auth.uid(),v_role,v_team,trim(v_name),trim(p_message)) RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_delete_owner_message(p_message_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.psl_is_auctioneer() THEN RAISE EXCEPTION 'Auctioneer access required'; END IF;
  DELETE FROM public.psl_auction_owner_messages WHERE id = p_message_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_issue_franchise_invite(p_franchise_id TEXT, p_hours INTEGER DEFAULT 72)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_code TEXT; v_user UUID := auth.uid();
BEGIN
  IF NOT public.psl_is_auctioneer() THEN RAISE EXCEPTION 'Auctioneer access required'; END IF;
  IF p_franchise_id NOT IN ('iu','kk','lq','pz','qg','raw','ms','hhk') THEN RAISE EXCEPTION 'Unknown franchise'; END IF;
  v_code := upper(encode(gen_random_bytes(18), 'hex'));
  INSERT INTO public.psl_franchise_invites(franchise_id, code_hash, expires_at, created_by)
  VALUES (p_franchise_id, crypt(v_code, gen_salt('bf')), NOW() + make_interval(hours => greatest(1, least(p_hours, 168))), v_user)
  ON CONFLICT (franchise_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
    used_at = NULL, created_by = EXCLUDED.created_by, created_at = NOW();
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.psl_claim_franchise(p_code TEXT, p_display_name TEXT, p_franchise_id TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_invite public.psl_franchise_invites%ROWTYPE; v_user UUID := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before claiming a franchise'; END IF;
  IF length(trim(coalesce(p_display_name, ''))) < 2 THEN RAISE EXCEPTION 'Enter your name'; END IF;
  IF EXISTS (SELECT 1 FROM public.psl_user_roles WHERE user_id = v_user) THEN RAISE EXCEPTION 'This account already has a role'; END IF;
  SELECT * INTO v_invite FROM public.psl_franchise_invites
    WHERE franchise_id = p_franchise_id AND used_at IS NULL AND expires_at > NOW()
      AND code_hash = crypt(upper(trim(p_code)), code_hash)
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or expired franchise invitation'; END IF;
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

-- Clear both the assignment and its private data before inviting a new owner.
CREATE OR REPLACE FUNCTION public.psl_release_franchise(p_franchise_id TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF public.psl_is_auctioneer() IS NOT TRUE THEN RAISE EXCEPTION 'Auctioneer access required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.psl_franchise_invites
    WHERE franchise_id = p_franchise_id AND created_by = auth.uid() AND used_at IS NOT NULL)
    THEN RAISE EXCEPTION 'Only the inviting auctioneer can release this franchise'; END IF;
  DELETE FROM public.psl_user_roles WHERE role = 'team_owner' AND franchise_id = p_franchise_id;
  DELETE FROM public.psl_private_team_state WHERE franchise_id = p_franchise_id;
  DELETE FROM public.psl_franchise_invites WHERE franchise_id = p_franchise_id;
END;
$$;
REVOKE ALL ON FUNCTION public.psl_release_franchise(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_release_franchise(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.psl_save_auction_state(p_room_id TEXT, p_state JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_role TEXT := public.psl_my_role(); v_team TEXT; v_owner_name TEXT; v_old JSONB; v_new_bids JSONB; v_old_bids JSONB;
        v_old_count INTEGER; v_new_count INTEGER; v_last JSONB; v_old_last JSONB; v_amount NUMERIC; v_minimum NUMERIC; v_team_purse NUMERIC;
        v_pos INTEGER; v_franchise JSONB; v_xi JSONB; v_leaders TEXT[] := ARRAY['playingXI','captainId','viceCaptainId'];
BEGIN
  IF v_role = 'admin' THEN
    INSERT INTO public.psl_auction_rooms(room_id, state) VALUES (p_room_id, p_state)
    ON CONFLICT (room_id) DO UPDATE SET state = EXCLUDED.state;
    RETURN;
  END IF;
  IF v_role IS DISTINCT FROM 'team_owner' THEN RAISE EXCEPTION 'Authenticated auction participant required'; END IF;
  IF p_room_id <> 'psl12-main' THEN RAISE EXCEPTION 'This account is not assigned to that auction room'; END IF;
  SELECT franchise_id, display_name INTO v_team, v_owner_name FROM public.psl_user_roles WHERE user_id = auth.uid();
  SELECT state INTO v_old FROM public.psl_auction_rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_old IS NULL THEN RAISE EXCEPTION 'Auction room has not been initialized by the auctioneer'; END IF;

  -- Accept a lineup only on the owner's existing team. The whole-room comparison
  -- below still protects the purse, roster, other franchises and auction results.
  IF v_old->'franchises' IS DISTINCT FROM p_state->'franchises' THEN
    SELECT ord - 1 INTO v_pos FROM jsonb_array_elements(v_old->'franchises')
      WITH ORDINALITY f(value,ord) WHERE value->>'id' = v_team;
    v_franchise := p_state->'franchises'->v_pos;
    IF v_pos IS NULL OR (v_franchise - v_leaders) IS DISTINCT FROM ((v_old->'franchises'->v_pos) - v_leaders)
      THEN RAISE EXCEPTION 'Only your own playing XI can be edited'; END IF;
    v_xi := v_franchise->'playingXI';
    IF jsonb_typeof(v_xi) IS DISTINCT FROM 'array' OR jsonb_array_length(v_xi) <> 11
      OR (SELECT count(DISTINCT p->>'id') FROM jsonb_array_elements(v_old->'players') p
          WHERE p->>'soldToFranchiseId' = v_team AND v_xi ? (p->>'id')) <> 11
      THEN RAISE EXCEPTION 'Select 11 distinct players from your squad'; END IF;
    IF (v_franchise ? 'captainId' AND NOT coalesce(v_xi ? (v_franchise->>'captainId'),false))
      OR (v_franchise ? 'viceCaptainId' AND NOT coalesce(v_xi ? (v_franchise->>'viceCaptainId'),false))
      OR v_franchise->>'captainId' = v_franchise->>'viceCaptainId'
      THEN RAISE EXCEPTION 'Select distinct leaders from the playing XI'; END IF;
    v_old := jsonb_set(v_old, ARRAY['franchises',v_pos::text], v_franchise);
  END IF;

  -- Further changes are limited to own bid/status, watchlist and authored chat.
  IF (v_old - ARRAY['currentBids','franchiseStatuses','watchlists','messages','timer','timerExpiresAt','isTimerRunning','eventLogs'])
     IS DISTINCT FROM (p_state - ARRAY['currentBids','franchiseStatuses','watchlists','messages','timer','timerExpiresAt','isTimerRunning','eventLogs'])
  THEN RAISE EXCEPTION 'Team owners cannot change auction configuration or results'; END IF;

  v_old_bids := coalesce(v_old->'currentBids', '[]'::jsonb);
  v_new_bids := coalesce(p_state->'currentBids', '[]'::jsonb);
  v_old_count := jsonb_array_length(v_old_bids); v_new_count := jsonb_array_length(v_new_bids);
  IF v_new_count NOT IN (v_old_count, v_old_count + 1) THEN RAISE EXCEPTION 'Invalid bid history update'; END IF;
  IF v_new_count = v_old_count + 1 THEN
    IF (SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(v_new_bids) WITH ORDINALITY e(value,ord) WHERE ord <= v_old_count)
       IS DISTINCT FROM v_old_bids THEN RAISE EXCEPTION 'Existing bids cannot be changed'; END IF;
    v_last := v_new_bids->(v_new_count-1);
    v_old_last := v_old_bids->(v_old_count-1);
    IF v_last->>'franchiseId' IS DISTINCT FROM v_team THEN RAISE EXCEPTION 'You can only bid for your assigned franchise'; END IF;
    IF v_last->>'franchiseName' IS DISTINCT FROM (SELECT f.value->>'name' FROM jsonb_array_elements(v_old->'franchises') AS f(value) WHERE f.value->>'id' = v_team)
       THEN RAISE EXCEPTION 'Bid franchise identity is invalid'; END IF;
    IF v_last->>'playerId' IS DISTINCT FROM (v_old->'players'->(coalesce((v_old->>'currentPlayerIndex')::INTEGER,0)))->>'id'
       OR v_old->>'auctionStatus' IS DISTINCT FROM 'Live' THEN RAISE EXCEPTION 'This player is not open for bidding'; END IF;
    v_amount := (v_last->>'amount')::NUMERIC;
    IF v_amount < coalesce((v_old_last->>'amount')::NUMERIC, ((v_old->'players'->(coalesce((v_old->>'currentPlayerIndex')::INTEGER,0)))->>'basePrice')::NUMERIC)
       OR v_amount <= coalesce((v_old_last->>'amount')::NUMERIC, 0) THEN RAISE EXCEPTION 'Bid is below the current price'; END IF;
    IF v_old_last IS NOT NULL THEN
      v_minimum := CASE WHEN (v_old_last->>'amount')::NUMERIC < 11000000 THEN 250000
                        WHEN (v_old_last->>'amount')::NUMERIC < 22000000 THEN 500000
                        WHEN (v_old_last->>'amount')::NUMERIC < 42000000 THEN 1000000 ELSE 1500000 END;
      SELECT coalesce((
        SELECT (tier->>'increment')::numeric
        FROM jsonb_array_elements(v_old->'settings'->'basePrices') AS tier
        WHERE (tier->>'price')::numeric <= (v_old_last->>'amount')::numeric
        ORDER BY (tier->>'price')::numeric DESC LIMIT 1
      ), (v_old->'settings'->'basePrices'->0->>'increment')::numeric, v_minimum) INTO v_minimum;
      IF v_amount < (v_old_last->>'amount')::NUMERIC + v_minimum THEN RAISE EXCEPTION 'Bid does not meet the minimum increment'; END IF;
    END IF;
    SELECT (f.value->>'remainingPurse')::NUMERIC INTO v_team_purse
      FROM jsonb_array_elements(v_old->'franchises') AS f(value) WHERE f.value->>'id' = v_team;
    IF v_team_purse IS NULL OR v_amount > v_team_purse THEN RAISE EXCEPTION 'Insufficient team purse'; END IF;
    IF v_old->>'isTimerRunning' IS DISTINCT FROM 'true'
       OR coalesce((v_old->>'timerExpiresAt')::numeric,0) <= extract(epoch FROM clock_timestamp())*1000
       OR (v_old->'players'->((v_old->>'currentPlayerIndex')::integer))->>'status' IS DISTINCT FROM 'upcoming'
       THEN RAISE EXCEPTION 'Bidding has closed for this player'; END IF;
    IF v_old_last->>'franchiseId'=v_team OR v_old->'franchiseStatuses'->>v_team='out' OR v_amount IS NULL
       THEN RAISE EXCEPTION 'This team cannot bid again'; END IF;
    IF p_state->>'isTimerRunning' IS DISTINCT FROM 'true'
       OR coalesce((p_state->>'timerExpiresAt')::numeric,0) > extract(epoch FROM clock_timestamp())*1000 + 1000*(5+coalesce((v_old#>>'{settings,defaultTimerSeconds}')::int,30))
       THEN RAISE EXCEPTION 'Bid timer extension exceeds the allowed window'; END IF;
    v_minimum := greatest(5,least(180,coalesce((v_old#>>'{settings,defaultTimerSeconds}')::int,30)));
    p_state := p_state || jsonb_build_object('timer',v_minimum,'timerExpiresAt',floor(extract(epoch FROM clock_timestamp())*1000)+v_minimum*1000);
  ELSE
    IF v_new_bids IS DISTINCT FROM v_old_bids THEN RAISE EXCEPTION 'Bid history cannot be changed'; END IF;
  END IF;

  IF (coalesce(v_old->'franchiseStatuses','{}'::jsonb) - v_team) IS DISTINCT FROM (coalesce(p_state->'franchiseStatuses','{}'::jsonb) - v_team)
     THEN RAISE EXCEPTION 'You can only change your own bidding status'; END IF;
  IF coalesce(p_state->'franchiseStatuses'->>v_team,'active') NOT IN ('active','skipped','out')
     THEN RAISE EXCEPTION 'Invalid bidding status'; END IF;
  IF p_state->'franchiseStatuses'->>v_team = 'out' AND (v_old->'currentBids'->-1->>'franchiseId') = v_team
     THEN RAISE EXCEPTION 'Leading team cannot withdraw'; END IF;
  IF (SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(coalesce(v_old->'watchlists','[]'::jsonb)) WITH ORDINALITY x(value,ord) WHERE value->>'franchiseId' <> v_team)
     IS DISTINCT FROM
     (SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(coalesce(p_state->'watchlists','[]'::jsonb)) WITH ORDINALITY x(value,ord) WHERE value->>'franchiseId' <> v_team)
  THEN RAISE EXCEPTION 'You cannot change another franchise watchlist'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'watchlists','[]'::jsonb)) x WHERE x->>'franchiseId' = v_team AND x->>'playerId' IS NULL) THEN
    RAISE EXCEPTION 'Invalid watchlist entry';
  END IF;
  IF jsonb_array_length(coalesce(p_state->'messages','[]'::jsonb)) < jsonb_array_length(coalesce(v_old->'messages','[]'::jsonb))
     THEN RAISE EXCEPTION 'Messages cannot be removed by team owners'; END IF;
  IF (SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(coalesce(p_state->'messages','[]'::jsonb)) WITH ORDINALITY x(value,ord) WHERE ord <= jsonb_array_length(coalesce(v_old->'messages','[]'::jsonb)))
     IS DISTINCT FROM coalesce(v_old->'messages','[]'::jsonb) THEN RAISE EXCEPTION 'Existing messages cannot be edited'; END IF;
  IF jsonb_array_length(coalesce(p_state->'messages','[]'::jsonb)) > jsonb_array_length(coalesce(v_old->'messages','[]'::jsonb)) THEN
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'messages','[]'::jsonb)) WITH ORDINALITY n(value,ord)
      WHERE ord > jsonb_array_length(coalesce(v_old->'messages','[]'::jsonb))
        AND (value->>'franchiseId' <> v_team OR value->>'senderId' <> v_team
          OR value->>'senderName' <> v_owner_name OR value->>'senderRole' <> 'team_owner')
    ) THEN RAISE EXCEPTION 'Message identity cannot be forged'; END IF;
  END IF;

  -- Owners cannot fake or rewrite audit entries; only append their own bid/pass/out events.
  IF (SELECT jsonb_agg(value ORDER BY ord) FROM jsonb_array_elements(coalesce(p_state->'eventLogs','[]'::jsonb)) WITH ORDINALITY x(value,ord) WHERE ord > jsonb_array_length(coalesce(v_old->'eventLogs','[]'::jsonb)) + 1)
     IS NOT NULL THEN RAISE EXCEPTION 'Only one owner event may be appended at a time'; END IF;
  IF (SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(coalesce(p_state->'eventLogs','[]'::jsonb)) WITH ORDINALITY x(value,ord) WHERE ord <= jsonb_array_length(coalesce(v_old->'eventLogs','[]'::jsonb)))
     IS DISTINCT FROM coalesce(v_old->'eventLogs','[]'::jsonb) THEN RAISE EXCEPTION 'Existing audit entries cannot be edited'; END IF;
  IF jsonb_array_length(coalesce(p_state->'eventLogs','[]'::jsonb)) > jsonb_array_length(coalesce(v_old->'eventLogs','[]'::jsonb)) THEN
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_state->'eventLogs') WITH ORDINALITY x(value,ord)
      WHERE ord > jsonb_array_length(coalesce(v_old->'eventLogs','[]'::jsonb))
      AND (value->>'franchiseId' <> v_team OR value->>'type' NOT IN ('bid','skip','out')))
      THEN RAISE EXCEPTION 'Invalid owner audit entry'; END IF;
  END IF;
  IF v_new_count = v_old_count AND (
    p_state->>'timerExpiresAt' IS DISTINCT FROM v_old->>'timerExpiresAt'
    OR p_state->>'isTimerRunning' IS DISTINCT FROM v_old->>'isTimerRunning'
  ) THEN RAISE EXCEPTION 'Only an accepted bid can extend the timer'; END IF;
  -- Pass and out actions must preserve the authoritative countdown snapshot.
  IF v_new_count = v_old_count THEN
    p_state := jsonb_set(p_state,'{timer}',coalesce(v_old->'timer','0'::jsonb));
  END IF;

  INSERT INTO public.psl_auction_rooms(room_id,state) VALUES(p_room_id,p_state)
  ON CONFLICT(room_id) DO UPDATE SET state = EXCLUDED.state;
END;
$$;

REVOKE ALL ON FUNCTION public.psl_issue_franchise_invite(TEXT,INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_issue_franchise_invite(TEXT,INTEGER) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_activate_confirmed_auctioneer(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_activate_confirmed_auctioneer(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_provision_confirmed_auctioneer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.psl_claim_franchise(TEXT,TEXT,TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_claim_franchise(TEXT,TEXT,TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.psl_save_auction_state(TEXT,JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psl_save_auction_state(TEXT,JSONB) TO authenticated;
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

-- Auctioneer accounts created by the app receive the internal admin role after
-- email confirmation. UI copy uses "Auctioneer"; "admin" stays the DB role key.

-- Player site foundations: per-player login codes and device sessions, avatars on
-- participants, and recaps (post-activity scenes pushed to the host screen and phones).
--
-- Codes and sessions live in tables anon cannot read (RLS on, no policies, no grants).
-- Everything goes through SECURITY DEFINER functions below. Session tokens are stored
-- hashed (sha256), so even a leaked table can't be replayed.
-- The admin functions trust anyone who knows the competition: that matches the rest of
-- the app (the admin page is open to anyone with the competition code).

-- ---------- Avatars ----------
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS avatar jsonb;

-- The participants table is publicly writable (like every table here), so guard the
-- avatar column: it only changes through player_save_avatar, which needs a session token.
CREATE OR REPLACE FUNCTION public.participants_guard_avatar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.avatar IS DISTINCT FROM OLD.avatar AND coalesce(current_setting('boast.avatar_write', true), '') <> 'on' THEN
    RAISE EXCEPTION 'avatar can only be changed by the player (player_save_avatar)' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER participants_guard_avatar BEFORE UPDATE OF avatar ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.participants_guard_avatar();

-- ---------- Login codes and sessions ----------
CREATE TABLE public.player_logins (
  participant_id uuid PRIMARY KEY REFERENCES public.participants(id) ON DELETE CASCADE,
  -- 6 chars from an unambiguous alphabet, stored without the dash (shown as ABC-DEF).
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.player_sessions (
  token_hash bytea PRIMARY KEY,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  device_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.player_sessions (participant_id);

ALTER TABLE public.player_logins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_logins, public.player_sessions FROM anon, authenticated, public;

-- Unambiguous alphabet: no 0/O, 1/I/L.
CREATE OR REPLACE FUNCTION public._player_new_code() RETURNS text
LANGUAGE plpgsql VOLATILE SET search_path = public, pg_temp AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  b bytea := uuid_send(gen_random_uuid());
  res text := '';
BEGIN
  -- Bytes 0-5 of a v4 UUID are fully random.
  FOR i IN 0..5 LOOP
    res := res || substr(alphabet, 1 + get_byte(b, i) % length(alphabet), 1);
  END LOOP;
  RETURN res;
END $$;

CREATE OR REPLACE FUNCTION public._player_token_hash(p_token text) RETURNS bytea
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
$$;

-- Give a participant a login code if they have none. Returns their code.
CREATE OR REPLACE FUNCTION public._player_ensure_code(p_participant uuid) RETURNS text
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE c text;
BEGIN
  SELECT code INTO c FROM player_logins WHERE participant_id = p_participant;
  IF c IS NOT NULL THEN RETURN c; END IF;
  LOOP
    BEGIN
      INSERT INTO player_logins (participant_id, code) VALUES (p_participant, _player_new_code())
      ON CONFLICT (participant_id) DO NOTHING;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      -- Code collision (rare): try another.
    END;
  END LOOP;
  SELECT code INTO c FROM player_logins WHERE participant_id = p_participant;
  RETURN c;
END $$;

-- Sign in on a phone: competition code + the player's own code. Returns one row with a
-- fresh session token, or no rows when either code is wrong.
CREATE OR REPLACE FUNCTION public.player_login(p_competition_code text, p_login_code text, p_device text DEFAULT NULL)
RETURNS TABLE (token text, participant_id uuid, competition_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  norm text := upper(regexp_replace(coalesce(p_login_code, ''), '[^A-Za-z0-9]', '', 'g'));
  pid uuid;
  cid uuid;
  tok text;
BEGIN
  SELECT l.participant_id, c.id INTO pid, cid
  FROM player_logins l
  JOIN participants p ON p.id = l.participant_id
  JOIN teams t ON t.id = p.team_id
  JOIN competitions c ON c.id = t.competition_id
  WHERE l.code = norm AND c.code = upper(trim(coalesce(p_competition_code, '')));
  IF pid IS NULL THEN
    RETURN;
  END IF;
  tok := encode(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()), 'hex');
  INSERT INTO player_sessions (token_hash, participant_id, device_id) VALUES (_player_token_hash(tok), pid, left(p_device, 200));
  token := tok;
  participant_id := pid;
  competition_id := cid;
  RETURN NEXT;
END $$;

-- Who a session token belongs to, or no rows if it was signed out (code reset,
-- participant removed). Touches last_seen_at at most once a minute.
CREATE OR REPLACE FUNCTION public.player_session(p_token text)
RETURNS TABLE (
  participant_id uuid, name text, team_id uuid, team_name text,
  competition_id uuid, competition_code text, avatar jsonb
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE h bytea := _player_token_hash(p_token);
BEGIN
  UPDATE player_sessions s SET last_seen_at = now()
  WHERE s.token_hash = h AND s.last_seen_at < now() - interval '1 minute';
  RETURN QUERY
  SELECT p.id, p.name, t.id, t.name, c.id, c.code, p.avatar
  FROM player_sessions s
  JOIN participants p ON p.id = s.participant_id
  JOIN teams t ON t.id = p.team_id
  JOIN competitions c ON c.id = t.competition_id
  WHERE s.token_hash = h;
END $$;

CREATE OR REPLACE FUNCTION public.player_logout(p_token text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  DELETE FROM player_sessions WHERE token_hash = _player_token_hash(p_token);
$$;

-- Save the signed-in player's avatar (JSON traits object, or null to clear).
-- Returns false when the token is not a live session.
CREATE OR REPLACE FUNCTION public.player_save_avatar(p_token text, p_avatar jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE pid uuid;
BEGIN
  IF p_avatar IS NOT NULL AND (jsonb_typeof(p_avatar) <> 'object' OR length(p_avatar::text) > 8000) THEN
    RAISE EXCEPTION 'avatar must be a JSON object under 8 KB' USING ERRCODE = '22023';
  END IF;
  SELECT s.participant_id INTO pid FROM player_sessions s WHERE s.token_hash = _player_token_hash(p_token);
  IF pid IS NULL THEN
    RETURN false;
  END IF;
  PERFORM set_config('boast.avatar_write', 'on', true);
  UPDATE participants SET avatar = p_avatar WHERE id = pid;
  PERFORM set_config('boast.avatar_write', '', true);
  RETURN true;
END $$;

-- Take the signed-in player's seat in a live trivia session from this device. A logged-in
-- player owns their seat, so it moves here even if another device held it.
-- Returns 'ok', 'signed_out' (bad token) or 'invalid' (session not in their competition).
CREATE OR REPLACE FUNCTION public.player_claim_trivia(p_token text, p_session uuid, p_device text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE pid uuid;
BEGIN
  SELECT s.participant_id INTO pid FROM player_sessions s WHERE s.token_hash = _player_token_hash(p_token);
  IF pid IS NULL THEN
    RETURN 'signed_out';
  END IF;
  RETURN trivia_claim_player(p_session, pid, p_device, true);
END $$;

-- Host: every participant in a competition with their login code (codes are created for
-- anyone missing one) and how many devices are signed in.
CREATE OR REPLACE FUNCTION public.admin_player_logins(p_competition_id uuid)
RETURNS TABLE (
  participant_id uuid, name text, team_id uuid, team_name text, code text,
  sessions integer, last_seen_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.id FROM participants p JOIN teams t ON t.id = p.team_id
    LEFT JOIN player_logins l ON l.participant_id = p.id
    WHERE t.competition_id = p_competition_id AND l.participant_id IS NULL
  LOOP
    PERFORM _player_ensure_code(r.id);
  END LOOP;
  RETURN QUERY
  SELECT p.id, p.name, t.id, t.name, l.code,
    (SELECT count(*)::integer FROM player_sessions s WHERE s.participant_id = p.id),
    (SELECT max(s.last_seen_at) FROM player_sessions s WHERE s.participant_id = p.id)
  FROM participants p
  JOIN teams t ON t.id = p.team_id
  JOIN player_logins l ON l.participant_id = p.id
  WHERE t.competition_id = p_competition_id
  ORDER BY t.created_at, t.name, p.name;
END $$;

-- Host: give a participant a new code and sign out every device using the old one.
-- Returns the new code (null if no such participant).
CREATE OR REPLACE FUNCTION public.admin_reset_player_code(p_participant_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM participants WHERE id = p_participant_id) THEN
    RETURN NULL;
  END IF;
  DELETE FROM player_sessions WHERE participant_id = p_participant_id;
  DELETE FROM player_logins WHERE participant_id = p_participant_id;
  RETURN _player_ensure_code(p_participant_id);
END $$;

REVOKE ALL ON FUNCTION public._player_new_code(), public._player_token_hash(text), public._player_ensure_code(uuid)
  FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.player_login(text, text, text), public.player_session(text), public.player_logout(text),
  public.player_save_avatar(text, jsonb), public.player_claim_trivia(text, uuid, text),
  public.admin_player_logins(uuid), public.admin_reset_player_code(uuid)
  FROM public;
GRANT EXECUTE ON FUNCTION public.player_login(text, text, text), public.player_session(text), public.player_logout(text),
  public.player_save_avatar(text, jsonb), public.player_claim_trivia(text, uuid, text),
  public.admin_player_logins(uuid), public.admin_reset_player_code(uuid)
  TO anon, authenticated;

-- ---------- Recaps ----------
-- One row per recap scene. kind picks the scene; payload carries the real results that
-- drive it (winner, loser, margin, matchups...); caption is KD's line, filled in later.
CREATE TABLE public.recaps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES public.activities(id) ON DELETE CASCADE,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  caption text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.recaps (competition_id, created_at DESC);
CREATE INDEX ON public.recaps (activity_id, created_at DESC);

ALTER TABLE public.recaps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read" ON public.recaps FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public insert" ON public.recaps FOR INSERT TO anon, authenticated WITH CHECK (true);
-- The caption lands after the scene starts (KD's API call), so updates are allowed too.
CREATE POLICY "Public update" ON public.recaps FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE ON public.recaps TO anon, authenticated;

-- ---------- Realtime for the player site ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['recaps','teams','activities','scores','participants'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

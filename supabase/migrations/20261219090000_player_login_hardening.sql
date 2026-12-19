-- Hardening for player logins and avatars (additive: new table, replaced functions, one
-- new trigger).
--
-- * player_login: failed attempts are logged per competition and throttled. More than 10
--   wrong codes from one device, or 60 from anyone, in 5 minutes for a competition raises
--   'too_many_attempts' (SQLSTATE P0429) until the window passes.
-- * Sessions expire after 60 days without being seen (last_seen_at slides on every use).
-- * The avatar guard also covers INSERT, and player_save_avatar only stores the flat trait
--   shape (known keys, short lowercase ids, a 0-99 number).
-- * player_claim_trivia returns 'invalid' for a missing device instead of a raw error.
--
-- Known, accepted limitation: admin_player_logins / admin_reset_player_code trust anyone who
-- knows a competition id, exactly like the admin page itself (open to anyone with the
-- competition code). admin_player_logins also creates missing codes as it lists them.

-- ---------- Failed login attempts ----------
CREATE TABLE IF NOT EXISTS public.player_login_failures (
  id bigserial PRIMARY KEY,
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  device_id text,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS player_login_failures_comp_time ON public.player_login_failures (competition_id, attempted_at DESC);
ALTER TABLE public.player_login_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_login_failures FROM anon, authenticated, public;

CREATE OR REPLACE FUNCTION public.player_login(p_competition_code text, p_login_code text, p_device text DEFAULT NULL)
RETURNS TABLE (token text, participant_id uuid, competition_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  norm text := upper(regexp_replace(coalesce(p_login_code, ''), '[^A-Za-z0-9]', '', 'g'));
  dev text := left(nullif(trim(coalesce(p_device, '')), ''), 200);
  pid uuid;
  cid uuid;
  tok text;
  n_dev integer;
  n_all integer;
BEGIN
  SELECT c.id INTO cid FROM competitions c WHERE c.code = upper(trim(coalesce(p_competition_code, '')));
  IF cid IS NULL THEN
    RETURN;
  END IF;

  SELECT count(*), count(*) FILTER (WHERE f.device_id IS NOT DISTINCT FROM dev)
  INTO n_all, n_dev
  FROM player_login_failures f
  WHERE f.competition_id = cid AND f.attempted_at > now() - interval '5 minutes';
  IF n_dev >= 10 OR n_all >= 60 THEN
    RAISE EXCEPTION 'too_many_attempts' USING ERRCODE = 'P0429', HINT = 'Wait a few minutes and try again.';
  END IF;

  SELECT l.participant_id INTO pid
  FROM player_logins l
  JOIN participants p ON p.id = l.participant_id
  JOIN teams t ON t.id = p.team_id
  WHERE l.code = norm AND t.competition_id = cid;
  IF pid IS NULL THEN
    INSERT INTO player_login_failures (competition_id, device_id) VALUES (cid, dev);
    -- Keep the log small.
    DELETE FROM player_login_failures WHERE attempted_at < now() - interval '1 day';
    RETURN;
  END IF;

  tok := encode(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()), 'hex');
  INSERT INTO player_sessions (token_hash, participant_id, device_id) VALUES (_player_token_hash(tok), pid, dev);
  token := tok;
  participant_id := pid;
  competition_id := cid;
  RETURN NEXT;
END $$;

-- ---------- Session lifetime ----------
-- The participant behind a live (seen in the last 60 days) session, or null.
CREATE OR REPLACE FUNCTION public._player_session_pid(p_token text) RETURNS uuid
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT s.participant_id FROM player_sessions s
  WHERE s.token_hash = _player_token_hash(p_token) AND s.last_seen_at > now() - interval '60 days'
$$;

CREATE OR REPLACE FUNCTION public.player_session(p_token text)
RETURNS TABLE (
  participant_id uuid, name text, team_id uuid, team_name text,
  competition_id uuid, competition_code text, avatar jsonb
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE h bytea := _player_token_hash(p_token);
BEGIN
  DELETE FROM player_sessions s WHERE s.token_hash = h AND s.last_seen_at <= now() - interval '60 days';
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

-- ---------- Avatar shape ----------
-- True when the value is the flat traits object: known keys only, ids are short lowercase
-- words, number is an integer 0-99.
CREATE OR REPLACE FUNCTION public._player_avatar_ok(p_avatar jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN jsonb_typeof(p_avatar) IS DISTINCT FROM 'object' OR length(p_avatar::text) > 4000 THEN false
  ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_each(p_avatar) e
      WHERE NOT (
        CASE
          WHEN e.key = 'v' THEN e.value = '1'::jsonb
          WHEN e.key = 'number' THEN
            CASE WHEN jsonb_typeof(e.value) = 'number'
              THEN (e.value #>> '{}')::numeric BETWEEN 0 AND 99
                AND (e.value #>> '{}')::numeric = round((e.value #>> '{}')::numeric)
              ELSE false END
          WHEN e.key IN ('skin','face','build','hair','hairColor','facialHair','brows','eyes','nose',
                         'glasses','top','topColor','accentColor','bottom','bottomColor','shoeColor',
                         'headwear','accessory','mouth','expression','ears','freckles','tattoo')
            THEN jsonb_typeof(e.value) = 'string' AND (e.value #>> '{}') ~ '^[a-z0-9_]{1,32}$'
          ELSE false
        END
      )
    ) END
$$;

CREATE OR REPLACE FUNCTION public.player_save_avatar(p_token text, p_avatar jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE pid uuid;
BEGIN
  IF p_avatar IS NOT NULL AND NOT _player_avatar_ok(p_avatar) THEN
    RAISE EXCEPTION 'avatar must be a traits object (known keys, short ids, number 0-99)' USING ERRCODE = '22023';
  END IF;
  pid := _player_session_pid(p_token);
  IF pid IS NULL THEN
    RETURN false;
  END IF;
  PERFORM set_config('boast.avatar_write', 'on', true);
  UPDATE participants SET avatar = p_avatar WHERE id = pid;
  PERFORM set_config('boast.avatar_write', '', true);
  RETURN true;
END $$;

-- Guard INSERT too: a new participant row can't arrive with an avatar already set.
CREATE OR REPLACE FUNCTION public.participants_guard_avatar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF coalesce(current_setting('boast.avatar_write', true), '') = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.avatar IS NOT NULL THEN
      RAISE EXCEPTION 'avatar can only be set by the player (player_save_avatar)' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.avatar IS DISTINCT FROM OLD.avatar THEN
    RAISE EXCEPTION 'avatar can only be changed by the player (player_save_avatar)' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS participants_guard_avatar_insert ON public.participants;
CREATE TRIGGER participants_guard_avatar_insert BEFORE INSERT ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.participants_guard_avatar();

-- ---------- Trivia seat ----------
CREATE OR REPLACE FUNCTION public.player_claim_trivia(p_token text, p_session uuid, p_device text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE pid uuid;
BEGIN
  pid := _player_session_pid(p_token);
  IF pid IS NULL THEN
    RETURN 'signed_out';
  END IF;
  IF p_session IS NULL OR nullif(trim(coalesce(p_device, '')), '') IS NULL THEN
    RETURN 'invalid';
  END IF;
  RETURN trivia_claim_player(p_session, pid, left(trim(p_device), 200), true);
END $$;

REVOKE ALL ON FUNCTION public._player_session_pid(text), public._player_avatar_ok(jsonb) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.player_login(text, text, text), public.player_session(text),
  public.player_save_avatar(text, jsonb), public.player_claim_trivia(text, uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.player_login(text, text, text), public.player_session(text),
  public.player_save_avatar(text, jsonb), public.player_claim_trivia(text, uuid, text) TO anon, authenticated;

-- ---------- Realtime: theme changes reach open pages ----------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'competitions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.competitions;
  END IF;
END $$;

-- Login throttle rework and recap guards (additive: replaced function, new constraints,
-- new trigger).
--
-- * player_login: attempts for one competition are serialised with a transaction advisory
--   lock, so a burst of parallel requests can't slip past the caps between the count and
--   the insert. The per-device cap stays at 10 wrong codes in 5 minutes. The competition-wide
--   cap goes from 60 to 300, so one person rotating device ids needs far more junk guesses
--   to lock a whole competition out. Players already signed in are never affected.
--   Trade-off (accepted): the competition-wide cap still applies to correct codes. Letting
--   correct codes through during a lockout would make the cap useless against brute force,
--   because device ids are whatever the client sends. At 300 per 5 minutes, a 20-player
--   competition and ~888M possible codes, a brute-forcer would need roughly 1.4 years on
--   average to hit any code.
-- * recaps: payload <= 64 KB, caption <= 1000 chars, kind <= 32 chars; the activity must
--   belong to the recap's competition; an update can only fill in a missing caption (once).
--   Recaps stay public to insert, like every other table here.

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

  -- One attempt at a time per competition (released at commit).
  PERFORM pg_advisory_xact_lock(hashtextextended('player_login:' || cid::text, 0));

  SELECT count(*), count(*) FILTER (WHERE f.device_id IS NOT DISTINCT FROM dev)
  INTO n_all, n_dev
  FROM player_login_failures f
  WHERE f.competition_id = cid AND f.attempted_at > now() - interval '5 minutes';
  IF n_dev >= 10 OR n_all >= 300 THEN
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

REVOKE ALL ON FUNCTION public.player_login(text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.player_login(text, text, text) TO anon, authenticated;

-- ---------- Recap guards ----------
ALTER TABLE public.recaps
  ADD CONSTRAINT recaps_payload_size CHECK (octet_length(payload::text) <= 65536),
  ADD CONSTRAINT recaps_caption_size CHECK (caption IS NULL OR length(caption) <= 1000),
  ADD CONSTRAINT recaps_kind_size CHECK (length(kind) BETWEEN 1 AND 32);

CREATE OR REPLACE FUNCTION public.recaps_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.activity_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM activities a WHERE a.id = NEW.activity_id AND a.competition_id = NEW.competition_id
    ) THEN
      RAISE EXCEPTION 'recap activity must belong to its competition' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  -- UPDATE: only a missing caption can be filled in.
  IF NEW.competition_id IS DISTINCT FROM OLD.competition_id
     OR NEW.activity_id IS DISTINCT FROM OLD.activity_id
     OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.payload IS DISTINCT FROM OLD.payload
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'only the caption of a recap can change' USING ERRCODE = '42501';
  END IF;
  IF NEW.caption IS DISTINCT FROM OLD.caption AND OLD.caption IS NOT NULL THEN
    RAISE EXCEPTION 'recap caption is already set' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS recaps_guard ON public.recaps;
CREATE TRIGGER recaps_guard BEFORE INSERT OR UPDATE ON public.recaps
FOR EACH ROW EXECUTE FUNCTION public.recaps_guard();

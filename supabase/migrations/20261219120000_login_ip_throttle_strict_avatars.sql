-- Login throttle by client IP, and strict avatar validation (additive: new column, new
-- index, replaced functions).
--
-- * player_login: the competition-wide cap used to be the only defence against a script that
--   rotates device ids, and at 300 failures / 5 min it was cheap to trip, locking every new
--   login (correct codes included) out of a competition. Failures now also record the client
--   IP (Cloudflare's cf-connecting-ip, which clients cannot spoof; x-real-ip as a fallback).
--   Caps per 5 minutes: 10 per device, 40 per IP (a whole party on one wifi still has plenty
--   of room for typos), and 3000 per competition as a last-resort backstop. Tripping the
--   competition cap now needs 75+ distinct IPs inside 5 minutes. Brute force stays hopeless:
--   ~888M codes, 20 players and 3000 guesses / 5 min is ~50 days on average for one hit.
--   Signed-in players are never affected.
-- * _player_avatar_ok: an avatar must be a complete traits object: exactly the keys the app
--   uses, every id one of the app's options (src/components/avatar/traits.ts, keep in sync),
--   v = 1 and number 0-99. NULL (clear the avatar) is still allowed by player_save_avatar.

ALTER TABLE public.player_login_failures ADD COLUMN IF NOT EXISTS ip text;
CREATE INDEX IF NOT EXISTS player_login_failures_ip_time ON public.player_login_failures (ip, attempted_at DESC) WHERE ip IS NOT NULL;

CREATE OR REPLACE FUNCTION public._request_ip() RETURNS text
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE h json;
BEGIN
  BEGIN
    h := nullif(current_setting('request.headers', true), '')::json;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  IF h IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN left(nullif(trim(coalesce(h->>'cf-connecting-ip', h->>'x-real-ip', '')), ''), 64);
END $$;
REVOKE ALL ON FUNCTION public._request_ip() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.player_login(p_competition_code text, p_login_code text, p_device text DEFAULT NULL)
RETURNS TABLE (token text, participant_id uuid, competition_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  norm text := upper(regexp_replace(coalesce(p_login_code, ''), '[^A-Za-z0-9]', '', 'g'));
  dev text := left(nullif(trim(coalesce(p_device, '')), ''), 200);
  v_ip text := _request_ip();
  pid uuid;
  cid uuid;
  tok text;
  n_dev integer;
  n_all integer;
  n_ip integer := 0;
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
  IF v_ip IS NOT NULL THEN
    SELECT count(*) INTO n_ip
    FROM player_login_failures f
    WHERE f.ip = v_ip AND f.attempted_at > now() - interval '5 minutes';
  END IF;
  IF n_dev >= 10 OR n_ip >= 40 OR n_all >= 3000 THEN
    RAISE EXCEPTION 'too_many_attempts' USING ERRCODE = 'P0429', HINT = 'Wait a few minutes and try again.';
  END IF;

  SELECT l.participant_id INTO pid
  FROM player_logins l
  JOIN participants p ON p.id = l.participant_id
  JOIN teams t ON t.id = p.team_id
  WHERE l.code = norm AND t.competition_id = cid;
  IF pid IS NULL THEN
    INSERT INTO player_login_failures (competition_id, device_id, ip) VALUES (cid, dev, v_ip);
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

-- ---------- Strict avatars ----------
CREATE OR REPLACE FUNCTION public._player_avatar_ok(p_avatar jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  WITH opts(o) AS (SELECT '{"skin":["porcelain","ivory","fair","light","light_medium","olive","medium","tan","brown","deep_brown","dark","very_dark"],"face":["oval","round","square","long","heart","wide"],"build":["lean","regular","broad"],"hair":["bald","buzz","crew","side_part","quiff","slick_back","curly_top","afro","locs","braids","cornrows","twists","long","wavy","ponytail","bun","bob","pixie","mullet","mohawk"],"hairColor":["black","dark_brown","brown","light_brown","auburn","ginger","dirty_blonde","blonde","platinum","grey","white","dyed_blue","dyed_pink","dyed_green","dyed_purple"],"facialHair":["none","stubble","mustache","handlebar","goatee","soul_patch","chinstrap","short_beard","full_beard","big_beard"],"brows":["natural","thick","thin","arched","straight","bushy"],"eyes":["round","almond","hooded","wide","lashes","tired"],"nose":["button","round","straight","broad","pointed","big"],"glasses":["none","round","square","thick","aviator","shades","sport"],"top":["tee","vneck","hoodie","jersey","tank","button_up","polo","flannel","jacket","sweater"],"topColor":["white","black","charcoal","grey","red","maroon","orange","yellow","lime","green","teal","sky","blue","navy","purple","pink","tan","olive"],"accentColor":["white","black","charcoal","grey","red","maroon","orange","yellow","lime","green","teal","sky","blue","navy","purple","pink","tan","olive"],"bottom":["jeans","chinos","joggers","shorts"],"bottomColor":["denim","light_denim","black","grey","khaki","olive","navy","brown","red"],"shoeColor":["white","black","charcoal","grey","red","maroon","orange","yellow","lime","green","teal","sky","blue","navy","purple","pink","tan","olive"],"headwear":["none","cap","cap_back","beanie","headband","bucket","bandana"],"accessory":["none","chain","earring","headphones","wristbands","watch","toothpick"]}'::jsonb)
  -- coalesce: a missing key yields NULL, which must read as "not ok".
  SELECT coalesce(CASE
    WHEN jsonb_typeof(p_avatar) IS DISTINCT FROM 'object' OR length(p_avatar::text) > 4000 THEN false
    ELSE
      -- v = 1
      p_avatar->'v' = '1'::jsonb
      -- number: an integer 0-99
      AND CASE WHEN jsonb_typeof(p_avatar->'number') = 'number'
            THEN (p_avatar->>'number')::numeric BETWEEN 0 AND 99
             AND (p_avatar->>'number')::numeric = round((p_avatar->>'number')::numeric)
            ELSE false END
      -- no keys beyond v, number and the option traits
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_object_keys(p_avatar) k, opts
        WHERE k NOT IN ('v', 'number') AND NOT (opts.o ? k)
      )
      -- every option trait present, as one of its ids
      AND NOT EXISTS (
        SELECT 1 FROM opts, jsonb_each(opts.o) e
        WHERE jsonb_typeof(p_avatar->e.key) IS DISTINCT FROM 'string'
           OR NOT (e.value ? (p_avatar->>e.key))
      )
  END, false)
  FROM opts
$$;

-- Reset code signs the old phone out within a second or two instead of at the next poll.
--
-- admin_reset_player_code now also sends a Realtime broadcast on the public topic
-- "player-session:<participant id>" (event "signed_out"). Signed-in phones listen on that
-- topic and re-check their token through player_session(), which stays the only authority:
-- the broadcast carries no secret, and a spoofed one only triggers a harmless re-check.
-- The broadcast is best-effort: if Realtime is unavailable the reset still succeeds and the
-- phones' regular poll picks it up.
--
-- Additive: same signature, same grants (CREATE OR REPLACE keeps them), same return value.

CREATE OR REPLACE FUNCTION public.admin_reset_player_code(p_participant_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  new_code text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM participants WHERE id = p_participant_id) THEN
    RETURN NULL;
  END IF;
  DELETE FROM player_sessions WHERE participant_id = p_participant_id;
  DELETE FROM player_logins WHERE participant_id = p_participant_id;
  new_code := _player_ensure_code(p_participant_id);
  BEGIN
    PERFORM realtime.send(
      jsonb_build_object('participant_id', p_participant_id),
      'signed_out',
      'player-session:' || p_participant_id::text,
      false
    );
  EXCEPTION WHEN OTHERS THEN
    -- Never fail a reset because the broadcast could not be queued.
    NULL;
  END;
  RETURN new_code;
END $$;

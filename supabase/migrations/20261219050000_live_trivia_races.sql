-- Close race windows in live trivia found in testing:
-- * two phones claiming the same free seat at once could both be told 'ok';
-- * an answer landing while the host read answers for the reveal was accepted but never scored;
-- * an answer landing during a skip was carried onto the replacement question.
-- The host now closes answers (answers_closed) before it reads them, and submits take a
-- share lock on the session so they serialize against that flip.

ALTER TABLE public.trivia_sessions ADD COLUMN answers_closed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.trivia_sessions_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'question' AND (TG_OP = 'INSERT' OR OLD.status <> 'question' OR OLD.question_index <> NEW.question_index
      OR OLD.question IS DISTINCT FROM NEW.question) THEN
    -- A new question: start its clock from the database and open answers.
    NEW.question_started_at := now();
    NEW.answers_closed := false;
  ELSIF TG_OP = 'UPDATE' THEN
    -- Only the trigger moves the clock.
    NEW.question_started_at := OLD.question_started_at;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.trivia_claim_player(p_session uuid, p_participant uuid, p_device text, p_force boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM trivia_sessions s
    JOIN participants p ON p.id = p_participant
    JOIN teams t ON t.id = p.team_id AND t.competition_id = s.competition_id
    WHERE s.id = p_session
  ) THEN
    RETURN 'invalid';
  END IF;
  -- Atomic: a seat held by another device only changes hands with p_force.
  INSERT INTO trivia_players (session_id, participant_id, device_id) VALUES (p_session, p_participant, p_device)
  ON CONFLICT (session_id, participant_id) DO UPDATE SET device_id = EXCLUDED.device_id
    WHERE p_force OR trivia_players.device_id = EXCLUDED.device_id;
  IF NOT FOUND THEN
    RETURN 'taken';
  END IF;
  DELETE FROM trivia_players WHERE session_id = p_session AND device_id = p_device AND participant_id <> p_participant;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.trivia_submit_answer(p_session uuid, p_participant uuid, p_device text, p_index integer, p_choice integer)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s trivia_sessions%ROWTYPE; elapsed integer; inserted integer;
BEGIN
  SELECT * INTO s FROM trivia_sessions WHERE id = p_session FOR SHARE;
  IF NOT FOUND OR s.status <> 'question' OR s.question_index <> p_index OR s.answers_closed THEN
    RETURN 'closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM trivia_players WHERE session_id = p_session AND participant_id = p_participant AND device_id = p_device) THEN
    RETURN 'not_joined';
  END IF;
  elapsed := GREATEST(0, (EXTRACT(EPOCH FROM (now() - s.question_started_at)) * 1000)::integer);
  IF elapsed > s.duration_ms + 1500 THEN
    RETURN 'late';
  END IF;
  INSERT INTO trivia_answers (session_id, question_index, participant_id, choice, elapsed_ms)
  VALUES (p_session, p_index, p_participant, p_choice, LEAST(elapsed, s.duration_ms))
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN CASE WHEN inserted = 1 THEN 'ok' ELSE 'already' END;
END $$;

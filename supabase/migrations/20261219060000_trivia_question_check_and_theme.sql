-- An answer tapped on a skipped question (a phone a beat behind) must not count for its
-- replacement at the same index: answers now name the question they were for.
DROP FUNCTION public.trivia_submit_answer(uuid, uuid, text, integer, integer);

CREATE FUNCTION public.trivia_submit_answer(p_session uuid, p_participant uuid, p_device text, p_index integer, p_question text, p_choice integer)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s trivia_sessions%ROWTYPE; elapsed integer; inserted integer;
BEGIN
  SELECT * INTO s FROM trivia_sessions WHERE id = p_session FOR SHARE;
  IF NOT FOUND OR s.status <> 'question' OR s.question_index <> p_index OR s.answers_closed
     OR (s.question->>'id') IS DISTINCT FROM p_question THEN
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

GRANT EXECUTE ON FUNCTION public.trivia_submit_answer(uuid, uuid, text, integer, text, integer) TO anon, authenticated;

-- Per-competition look, chosen in the Settings tab. Players' phones follow it too.
ALTER TABLE public.competitions ADD COLUMN theme text NOT NULL DEFAULT 'classic' CHECK (theme IN ('classic', 'party'));

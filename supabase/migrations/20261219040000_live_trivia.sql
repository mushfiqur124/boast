-- Live (Kahoot-style) trivia: the host runs a session, players join on their phones
-- as one of the competition's participants and answer each question against a timer.
-- The host's browser drives the session; Supabase Realtime pushes every change.

CREATE TABLE public.trivia_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','question','reveal','finished')),
  question_index integer NOT NULL DEFAULT -1,
  total_questions integer NOT NULL DEFAULT 0,
  -- The current question as players see it: {id, category, question, choices[4]}. No answer.
  question jsonb,
  -- Index into question.choices; only set once the question is revealed.
  correct smallint,
  duration_ms integer NOT NULL DEFAULT 20000 CHECK (duration_ms BETWEEN 3000 AND 120000),
  question_started_at timestamptz,
  -- Cumulative points: [{participant_id, points, last}] where last is this question's points.
  leaderboard jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Host-only state needed to resume: queue, orders, categories, team ids, skipped.
  host_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.trivia_sessions (competition_id, created_at DESC);
CREATE INDEX ON public.trivia_sessions (activity_id);

CREATE TABLE public.trivia_players (
  session_id uuid NOT NULL REFERENCES public.trivia_sessions(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, participant_id)
);

CREATE TABLE public.trivia_answers (
  session_id uuid NOT NULL REFERENCES public.trivia_sessions(id) ON DELETE CASCADE,
  question_index integer NOT NULL,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  choice smallint NOT NULL CHECK (choice BETWEEN 0 AND 3),
  elapsed_ms integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, question_index, participant_id)
);

-- Question timing uses the database clock so phones with a skewed clock are treated fairly.
CREATE OR REPLACE FUNCTION public.trivia_sessions_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'question' AND (TG_OP = 'INSERT' OR OLD.status <> 'question' OR OLD.question_index <> NEW.question_index
      OR OLD.question IS DISTINCT FROM NEW.question) THEN
    NEW.question_started_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trivia_sessions_touch BEFORE INSERT OR UPDATE ON public.trivia_sessions
FOR EACH ROW EXECUTE FUNCTION public.trivia_sessions_touch();

CREATE OR REPLACE FUNCTION public.trivia_now() RETURNS timestamptz
LANGUAGE sql STABLE AS $$ SELECT now() $$;

-- Join a session as a participant. One device plays as one participant; claiming a
-- participant another device holds needs p_force (someone switched phones).
CREATE OR REPLACE FUNCTION public.trivia_claim_player(p_session uuid, p_participant uuid, p_device text, p_force boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE holder text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM trivia_sessions s
    JOIN participants p ON p.id = p_participant
    JOIN teams t ON t.id = p.team_id AND t.competition_id = s.competition_id
    WHERE s.id = p_session
  ) THEN
    RETURN 'invalid';
  END IF;
  SELECT device_id INTO holder FROM trivia_players WHERE session_id = p_session AND participant_id = p_participant;
  IF holder IS NOT NULL AND holder <> p_device AND NOT p_force THEN
    RETURN 'taken';
  END IF;
  DELETE FROM trivia_players WHERE session_id = p_session AND device_id = p_device AND participant_id <> p_participant;
  INSERT INTO trivia_players (session_id, participant_id, device_id) VALUES (p_session, p_participant, p_device)
  ON CONFLICT (session_id, participant_id) DO UPDATE SET device_id = EXCLUDED.device_id;
  RETURN 'ok';
END $$;

-- Lock in an answer. The first answer counts; late answers and answers for any
-- question but the live one are refused. Returns 'ok', 'already', 'closed', 'late' or 'not_joined'.
CREATE OR REPLACE FUNCTION public.trivia_submit_answer(p_session uuid, p_participant uuid, p_device text, p_index integer, p_choice integer)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s trivia_sessions%ROWTYPE; elapsed integer; inserted integer;
BEGIN
  SELECT * INTO s FROM trivia_sessions WHERE id = p_session;
  IF NOT FOUND OR s.status <> 'question' OR s.question_index <> p_index THEN
    RETURN 'closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM trivia_players WHERE session_id = p_session AND participant_id = p_participant AND device_id = p_device) THEN
    RETURN 'not_joined';
  END IF;
  elapsed := GREATEST(0, (EXTRACT(EPOCH FROM (now() - s.question_started_at)) * 1000)::integer);
  -- Small grace for network latency on a last-second tap.
  IF elapsed > s.duration_ms + 1500 THEN
    RETURN 'late';
  END IF;
  INSERT INTO trivia_answers (session_id, question_index, participant_id, choice, elapsed_ms)
  VALUES (p_session, p_index, p_participant, p_choice, LEAST(elapsed, s.duration_ms))
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN CASE WHEN inserted = 1 THEN 'ok' ELSE 'already' END;
END $$;

-- The app has no auth: anon clients read and write everything, like the other tables.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['trivia_sessions','trivia_players','trivia_answers'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Public access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', t);
    EXECUTE format('GRANT ALL ON public.%I TO anon, authenticated', t);
    EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION public.trivia_now(), public.trivia_claim_player(uuid, uuid, text, boolean),
  public.trivia_submit_answer(uuid, uuid, text, integer, integer) TO anon, authenticated;

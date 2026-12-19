-- How an individual activity is scored:
--   score     - each player enters a number, higher is better (push-ups, Kahoot points)
--   placement - each player gets a finishing place, 1 is best (Tapple)
--   matches   - 1v1 matches between players on different teams; wins count (arm wrestling)
ALTER TABLE public.activities
  ADD COLUMN format text NOT NULL DEFAULT 'score'
  CHECK (format IN ('score', 'placement', 'matches'));

CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  player1_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  player2_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  winner_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (player1_id <> player2_id),
  CHECK (winner_id IN (player1_id, player2_id))
);

CREATE INDEX ON public.matches (activity_id);

ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access" ON public.matches FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

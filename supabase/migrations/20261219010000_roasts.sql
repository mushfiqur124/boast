-- AI roast + tier list results. Latest row per competition is the one shown.
CREATE TABLE public.roasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  content jsonb NOT NULL,
  spice text NOT NULL DEFAULT 'medium',
  model text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON public.roasts (competition_id, created_at DESC);

ALTER TABLE public.roasts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access" ON public.roasts FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Ping Pong is now scored as 1v1 matches; convert any unscored team-format Ping Pong
UPDATE public.activities a
SET type = 'individual', format = 'matches', unit = NULL
WHERE a.name = 'Ping Pong' AND a.type = 'team'
  AND NOT EXISTS (SELECT 1 FROM public.scores s WHERE s.activity_id = a.id);

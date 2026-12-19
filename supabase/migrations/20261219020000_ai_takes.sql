-- Cached AI commentary for the Standings tab; regenerated only when results change (data_hash).
CREATE TABLE public.ai_takes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  data_hash text NOT NULL,
  content jsonb NOT NULL,
  model text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.ai_takes (competition_id, created_at DESC);
ALTER TABLE public.ai_takes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access" ON public.ai_takes FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

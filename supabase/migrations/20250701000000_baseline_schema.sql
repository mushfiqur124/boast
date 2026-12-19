-- Baseline schema, reconstructed from src/integrations/supabase/types.ts after the
-- original project (qqmtgxwbnxflbttbbbba) could no longer be restored.
-- Defaults for scoring_rules and competitions.status are best guesses.

CREATE TABLE public.competitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  name text NOT NULL,
  captain text NOT NULL,
  total_score integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL,
  unit text,
  winner text,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- individual_score and score_type are added by the later 20250702 migration.
CREATE TABLE public.scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  team_id uuid REFERENCES public.teams(id) ON DELETE CASCADE,
  participant_id uuid REFERENCES public.participants(id) ON DELETE CASCADE,
  value numeric,
  points_earned integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.scoring_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL UNIQUE REFERENCES public.competitions(id) ON DELETE CASCADE,
  team_win_points integer NOT NULL DEFAULT 3,
  team_loss_points integer NOT NULL DEFAULT 0,
  first_place_bonus integer NOT NULL DEFAULT 2,
  second_place_bonus integer NOT NULL DEFAULT 1,
  last_place_penalty integer NOT NULL DEFAULT -1,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX ON public.teams (competition_id);
CREATE INDEX ON public.participants (team_id);
CREATE INDEX ON public.activities (competition_id);
CREATE INDEX ON public.scores (activity_id);
CREATE INDEX ON public.scores (team_id);
CREATE INDEX ON public.scores (participant_id);

-- The app has no auth: anon clients read and write everything.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['competitions','teams','participants','activities','scores','scoring_rules'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Public access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- Public storage bucket for landing page images.
INSERT INTO storage.buckets (id, name, public) VALUES ('assets', 'assets', true)
ON CONFLICT (id) DO NOTHING;

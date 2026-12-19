-- Head-to-head lineups with doubles and tiebreaks.
--   activities.lineup: the planned matches plus results so far (editable, saved as you go)
--   activities.individual_bonuses: off = only the team result counts (no +1st/-last player bonuses)
--   matches.player1b_id / player2b_id: doubles partners; winner_id stays the winning side's lead player
--   matches.stage: 'main' or 'tiebreak' (tiebreak only counts when the main matches end level)
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS lineup jsonb;
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS individual_bonuses boolean NOT NULL DEFAULT true;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS player1b_id uuid REFERENCES public.participants(id) ON DELETE CASCADE;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS player2b_id uuid REFERENCES public.participants(id) ON DELETE CASCADE;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'main' CHECK (stage IN ('main', 'tiebreak'));

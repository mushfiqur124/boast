-- Rounds: an individual activity played over several rounds (e.g. Wikipedia Race).
-- Each player's score is the number of rounds they won; team total is the sum.
ALTER TABLE public.activities DROP CONSTRAINT activities_format_check;
ALTER TABLE public.activities ADD CONSTRAINT activities_format_check CHECK (format IN ('score','placement','matches','trivia','rounds'));

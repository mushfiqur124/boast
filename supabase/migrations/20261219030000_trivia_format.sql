-- Kahoot Trivia is played in-app: host awards each question to a team (or both on a tie).
ALTER TABLE public.activities DROP CONSTRAINT activities_format_check;
ALTER TABLE public.activities ADD CONSTRAINT activities_format_check CHECK (format IN ('score','placement','matches','trivia'));
UPDATE public.activities a SET type = 'team', format = 'trivia', unit = NULL
WHERE a.name = 'Kahoot Trivia' AND NOT EXISTS (SELECT 1 FROM public.scores s WHERE s.activity_id = a.id);

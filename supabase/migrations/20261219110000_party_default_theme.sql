-- New competitions start in the Party theme. Existing competitions keep their theme.
ALTER TABLE public.competitions ALTER COLUMN theme SET DEFAULT 'party';

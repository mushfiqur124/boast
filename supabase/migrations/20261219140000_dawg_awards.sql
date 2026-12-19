-- Dawg of the Year: end-of-year superlatives voted in a Google Form. One row per competition
-- holds the responses sheet link, the setup (category weights, extra people who are not on a
-- team, name aliases, intro slides) and the last fetched responses, so the show can replay
-- without refetching. Open to anon like the rest of the app.
CREATE TABLE public.dawg_awards (
  competition_id uuid PRIMARY KEY REFERENCES public.competitions(id) ON DELETE CASCADE,
  sheet_url text,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(settings) = 'object' AND length(settings::text) < 400000),
  responses jsonb CHECK (responses IS NULL OR length(responses::text) < 2000000),
  fetched_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.dawg_awards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access" ON public.dawg_awards FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dawg_awards TO anon, authenticated;

-- People's photos for the show (used instead of avatars), uploaded from the setup page into
-- the public assets bucket under dawg/<competition id>/.
CREATE POLICY "dawg photos upload" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'assets' AND (storage.foldername(name))[1] = 'dawg' AND lower(storage.extension(name)) IN ('jpg','jpeg','png','webp'));
CREATE POLICY "dawg photos update" ON storage.objects FOR UPDATE TO anon, authenticated
  USING (bucket_id = 'assets' AND (storage.foldername(name))[1] = 'dawg')
  WITH CHECK (bucket_id = 'assets' AND (storage.foldername(name))[1] = 'dawg' AND lower(storage.extension(name)) IN ('jpg','jpeg','png','webp'));
CREATE POLICY "dawg photos read" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'assets' AND (storage.foldername(name))[1] = 'dawg');

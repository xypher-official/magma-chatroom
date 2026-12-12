CREATE TABLE public.plus_personalization (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 favorite_themes text[] NOT NULL DEFAULT '{}',
 bubble_color text,
 profile_mood text NOT NULL DEFAULT 'none',
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.plus_personalization TO authenticated;
GRANT ALL ON public.plus_personalization TO service_role;
ALTER TABLE public.plus_personalization ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own Plus preferences" ON public.plus_personalization FOR SELECT TO authenticated USING (user_id = auth.uid());
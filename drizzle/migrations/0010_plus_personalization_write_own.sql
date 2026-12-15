GRANT INSERT, UPDATE ON public.plus_personalization TO authenticated;
CREATE POLICY "Users insert own personalization" ON public.plus_personalization FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own personalization" ON public.plus_personalization FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
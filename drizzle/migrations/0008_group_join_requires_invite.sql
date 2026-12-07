DROP POLICY IF EXISTS "owner or admin add members" ON public.group_members;
CREATE POLICY "owner or admin add members" ON public.group_members
FOR INSERT TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_members.group_id AND g.owner_id = auth.uid())
  OR (auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM public.group_invites i
    WHERE i.group_id = group_members.group_id AND i.invitee_id = auth.uid() AND i.status = 'pending'
  ))
);
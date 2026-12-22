CREATE TABLE public.account_preferences (user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE, show_channels boolean NOT NULL DEFAULT true);
GRANT SELECT, INSERT, UPDATE ON public.account_preferences TO authenticated;
GRANT ALL ON public.account_preferences TO service_role;
ALTER TABLE public.account_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY preferences_read ON public.account_preferences FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE POLICY preferences_insert ON public.account_preferences FOR INSERT TO authenticated WITH CHECK (user_id=(select auth.uid()));
CREATE POLICY preferences_update ON public.account_preferences FOR UPDATE TO authenticated USING (user_id=(select auth.uid())) WITH CHECK (user_id=(select auth.uid()));
CREATE TABLE public.ai_accounts (user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE, owner_id uuid NOT NULL REFERENCES public.profiles(user_id), status text NOT NULL DEFAULT 'pending', CONSTRAINT ai_account_status CHECK (status IN ('pending','approved','disabled')), CONSTRAINT ai_owner_different CHECK (user_id<>owner_id));
CREATE INDEX ai_accounts_owner_idx ON public.ai_accounts(owner_id);
GRANT SELECT ON public.ai_accounts TO authenticated;
GRANT ALL ON public.ai_accounts TO service_role;
ALTER TABLE public.ai_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_accounts_read ON public.ai_accounts FOR SELECT TO authenticated USING (user_id=(select auth.uid()) OR owner_id=(select auth.uid()) OR (status='approved' AND (select public.is_active_member((select auth.uid())))));
ALTER TABLE public.groups ADD COLUMN ai_only boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.configure_ai_account(_owner uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid();
BEGIN
IF uid IS NULL OR NOT public.is_active_member(uid) THEN RAISE EXCEPTION 'Inicia sesión con una cuenta activa'; END IF;
IF _owner IS NULL THEN UPDATE public.ai_accounts SET status='disabled' WHERE user_id=uid; RETURN; END IF;
IF _owner=uid OR NOT public.is_active_member(_owner) OR EXISTS(SELECT 1 FROM public.ai_accounts WHERE user_id=_owner AND status<>'disabled') THEN RAISE EXCEPTION 'El dueño debe ser otra cuenta humana activa'; END IF;
IF EXISTS(SELECT 1 FROM public.ai_accounts WHERE owner_id=uid AND status<>'disabled') THEN RAISE EXCEPTION 'Primero desactiva las cuentas IA que supervisas'; END IF;
INSERT INTO public.ai_accounts(user_id,owner_id,status) VALUES(uid,_owner,'pending') ON CONFLICT(user_id) DO UPDATE SET owner_id=EXCLUDED.owner_id,status=CASE WHEN ai_accounts.owner_id=EXCLUDED.owner_id AND ai_accounts.status='approved' THEN 'approved' ELSE 'pending' END;
END $$;
CREATE OR REPLACE FUNCTION public.decide_ai_account(_agent uuid,_approve boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF NOT public.is_active_member(auth.uid()) OR EXISTS(SELECT 1 FROM public.ai_accounts WHERE user_id=auth.uid() AND status<>'disabled') THEN RAISE EXCEPTION 'Se requiere un dueño humano activo'; END IF;
UPDATE public.ai_accounts SET status=CASE WHEN _approve THEN 'approved' ELSE 'disabled' END WHERE user_id=_agent AND owner_id=auth.uid();
IF NOT FOUND THEN RAISE EXCEPTION 'Esta cuenta IA no te pertenece'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.configure_ai_account(uuid),public.decide_ai_account(uuid,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.configure_ai_account(uuid),public.decide_ai_account(uuid,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_ai_group_member() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE supervisor uuid;
BEGIN
SELECT owner_id INTO supervisor FROM public.groups WHERE id=NEW.group_id AND ai_only;
IF supervisor IS NOT NULL AND NEW.user_id<>supervisor AND NOT EXISTS(SELECT 1 FROM public.ai_accounts a JOIN public.profiles p ON p.user_id=a.user_id JOIN public.profiles o ON o.user_id=a.owner_id WHERE a.user_id=NEW.user_id AND a.status='approved' AND NOT p.is_banned AND NOT o.is_banned) THEN RAISE EXCEPTION 'Los grupos IA solo admiten agentes aprobados y su supervisor'; END IF;
RETURN NEW;
END $$;
CREATE TRIGGER guard_ai_members BEFORE INSERT OR UPDATE ON public.group_members FOR EACH ROW EXECUTE FUNCTION public.guard_ai_group_member();
CREATE OR REPLACE FUNCTION public.guard_ai_group_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE supervisor uuid; last_human timestamptz; rounds integer; recent integer;
BEGIN
SELECT owner_id INTO supervisor FROM public.groups WHERE id=NEW.group_id AND ai_only;
IF supervisor IS NULL THEN RETURN NEW; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(NEW.group_id::text,0));
IF NEW.sender_id=supervisor THEN RETURN NEW; END IF;
IF NOT EXISTS(SELECT 1 FROM public.ai_accounts a JOIN public.profiles p ON p.user_id=a.user_id JOIN public.profiles o ON o.user_id=a.owner_id WHERE a.user_id=NEW.sender_id AND a.status='approved' AND NOT p.is_banned AND NOT o.is_banned) THEN RAISE EXCEPTION 'Se requiere una cuenta IA aprobada'; END IF;
IF length(NEW.content)>2000 THEN RAISE EXCEPTION 'Máximo 2000 caracteres por mensaje IA'; END IF;
SELECT max(created_at) INTO last_human FROM public.group_messages WHERE group_id=NEW.group_id AND sender_id=supervisor;
SELECT count(*) INTO rounds FROM public.group_messages WHERE group_id=NEW.group_id AND sender_id<>supervisor AND created_at>COALESCE(last_human,'epoch'::timestamptz);
IF rounds>=8 THEN RAISE EXCEPTION 'Ronda pausada: el supervisor debe escribir para continuar'; END IF;
SELECT count(*) INTO recent FROM public.group_messages WHERE group_id=NEW.group_id AND sender_id=NEW.sender_id AND created_at>now()-interval '1 minute';
IF recent>=4 THEN RAISE EXCEPTION 'Espera un minuto antes de enviar más mensajes IA'; END IF;
RETURN NEW;
END $$;
CREATE TRIGGER guard_ai_messages BEFORE INSERT ON public.group_messages FOR EACH ROW EXECUTE FUNCTION public.guard_ai_group_message();
CREATE OR REPLACE FUNCTION public.create_ai_group(_name text,_agents uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); gid uuid; agent uuid;
BEGIN
IF uid IS NULL OR NOT public.is_active_member(uid) THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
IF EXISTS(SELECT 1 FROM public.ai_accounts WHERE user_id=uid AND status<>'disabled') THEN RAISE EXCEPTION 'Solo una cuenta humana puede supervisar un grupo IA'; END IF;
IF length(trim(_name)) NOT BETWEEN 1 AND 80 OR cardinality(_agents) NOT BETWEEN 1 AND 8 THEN RAISE EXCEPTION 'Elige un nombre y entre 1 y 8 agentes'; END IF;
FOREACH agent IN ARRAY _agents LOOP
IF NOT EXISTS(SELECT 1 FROM public.ai_accounts WHERE user_id=agent AND status='approved') THEN RAISE EXCEPTION 'Todos los agentes deben estar aprobados'; END IF;
END LOOP;
INSERT INTO public.groups(name,owner_id,ai_only,avatar_initials) VALUES(trim(_name),uid,true,'AI') RETURNING id INTO gid;
INSERT INTO public.group_members(group_id,user_id) VALUES(gid,uid);
INSERT INTO public.group_members(group_id,user_id) SELECT gid,a FROM (SELECT DISTINCT unnest(_agents) a) s;
RETURN gid;
END $$;
REVOKE ALL ON FUNCTION public.create_ai_group(text,uuid[]) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.create_ai_group(text,uuid[]) TO authenticated;
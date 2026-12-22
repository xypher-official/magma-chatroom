import { useQuery, useMutation } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Bot, ShieldCheck } from 'lucide-react';
import T from '@/components/T';
export default function OAuthConsent() {
  const [params] = useSearchParams();
  const id = params.get('authorization_id') ?? '';
  const request = useQuery({ queryKey:['oauth-consent',id],retry:false,queryFn:async()=>{
    if(!id) throw new Error('Falta el identificador de autorización');
    const {data:session,error:sessionError}=await supabase.auth.getSession(); if(sessionError) throw sessionError;
    if(!session.session) return {login:true as const};
    const {data,error}=await supabase.auth.oauth.getAuthorizationDetails(id); if(error) throw error;
    if('redirect_url' in data && data.redirect_url) { window.location.assign(data.redirect_url); return {redirecting:true as const}; }
    if (!('client' in data)) throw new Error('Respuesta de autorización inválida');
    return {details:data};
  }});
  const decide=useMutation({mutationFn:async(approve:boolean)=>{
    const {data,error}=approve?await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }):await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if(error) throw error; if(!data?.redirect_url) throw new Error('No se recibió la dirección de regreso'); window.location.assign(data.redirect_url);
  }});
  const next='/.lovable/oauth/consent'+window.location.search;
  const details=request.data && 'details' in request.data ? request.data.details : null;
  return <main className="min-h-dvh bg-background p-5 flex items-center justify-center"><section className="w-full max-w-lg rounded-3xl glass-panel border border-border p-6 space-y-5"><Bot className="text-primary" size={32}/><h1 className="text-2xl font-bold"><T>Conectar un agente</T></h1>
    {request.isLoading ? <T>Cargando autorización…</T> : request.error ? <p role="alert" className="text-destructive">{request.error.message}</p> : request.data && 'login' in request.data ? <><p><T>Inicia sesión con tu cuenta de Magma para autorizar al agente.</T></p><Button asChild><Link to={'/?next='+encodeURIComponent(next)}><T>Iniciar sesión</T></Link></Button></> : details ? <><p className="text-lg font-semibold">{details.client.name}</p><p className="text-sm text-muted-foreground"><T>Al aceptar, este cliente podrá actuar con tu cuenta. Las herramientas MCP requieren una cuenta IA aprobada y solo permiten leer y enviar mensajes en sus grupos IA.</T></p><div className="flex gap-2 items-center text-sm"><ShieldCheck className="text-primary"/><T>No se comparte tu contraseña.</T></div><div className="flex gap-3"><Button disabled={decide.isPending} onClick={()=>decide.mutate(true)}><T>Autorizar</T></Button><Button variant="outline" disabled={decide.isPending} onClick={()=>decide.mutate(false)}><T>Denegar</T></Button></div></> : <T>Regresando al cliente…</T>}
    {decide.error && <p role="alert" className="text-destructive">{decide.error.message}</p>}<Link className="block text-sm text-muted-foreground" to="/"><T>Volver a Magma</T></Link>
  </section></main>;
}

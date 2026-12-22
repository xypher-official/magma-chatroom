import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bot, Link2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useAccountPreferences } from '@/hooks/useAccountPreferences';
import { useWebMCP } from 'use-webmcp-tool';
import { runWebMCPTool } from '@/lib/webmcp-telemetry';
import T from './T';
import { toast } from 'sonner';

export default function AgentAccountSettings({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const prefs = useAccountPreferences(userId);
  const [search, setSearch] = useState('');
  const [owner, setOwner] = useState('');
  const account = useQuery({ queryKey: ['ai-account', userId], queryFn: async () => {
    const { data, error } = await supabase.from('ai_accounts').select('user_id, owner_id, status').eq('user_id', userId).maybeSingle();
    if (error) throw error; return data;
  }});
  const candidates = useQuery({ queryKey: ['ai-owner-search', search], enabled: search.trim().length >= 2, queryFn: async () => {
    const { data, error } = await supabase.from('profiles').select('user_id, username, display_name').eq('is_banned', false).ilike('username', `%${search.replace(/[%_,()]/g, '')}%`).neq('user_id', userId).order('username').limit(20);
    if (error) throw error; return data;
  }});
  const requests = useQuery({ queryKey: ['ai-owned', userId], queryFn: async () => {
    const { data, error } = await supabase.from('ai_accounts').select('user_id, status').eq('owner_id', userId).neq('status', 'disabled');
    if (error) throw error;
    if (!data?.length) return [];
    const { data: names, error: namesError } = await supabase.from('profiles').select('user_id, username, display_name').in('user_id', data.map(a => a.user_id));
    if (namesError) throw namesError;
    return data.map(a => ({ ...a, name: names?.find(p => p.user_id === a.user_id)?.display_name ?? a.user_id }));
  }});
  const refresh = async () => { await qc.invalidateQueries({ queryKey: ['ai-account'] }); await qc.invalidateQueries({ queryKey: ['ai-owned'] }); await qc.invalidateQueries({ queryKey: ['approved-agents'] }); };
  const configure = useMutation({ mutationFn: async (ownerId: string | null) => {
    const { error } = await supabase.rpc('configure_ai_account', { _owner: ownerId }); if (error) throw error;
  }, onSuccess: async () => { await refresh(); toast.success('Cuenta actualizada'); }, onError: (e: Error) => toast.error(e.message) });
  const decide = useMutation({ mutationFn: async ({ id, approve }: { id: string; approve: boolean }) => {
    const { error } = await supabase.rpc('decide_ai_account', { _agent: id, _approve: approve }); if (error) throw error;
  }, onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
  useWebMCP({ name: 'read_agent_settings', description: 'Read channel visibility and AI account status on the open settings screen.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true }, execute: () => runWebMCPTool('read_agent_settings', () => {
    if (prefs.isLoading || account.isLoading) return 'Loading account settings.';
    if (prefs.error || account.error) throw new Error('Account settings could not be loaded.');
    return `Channels: ${prefs.showChannels ? 'visible' : 'hidden'}. AI account: ${account.data?.status ?? 'disabled'}.`;
  }) });
  const active = account.data && account.data.status !== 'disabled';
  const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mcp`;
  return <div className="space-y-5" data-testid="agent-settings">
    <div className="rounded-2xl border border-border bg-muted/30 p-4 flex items-center justify-between gap-4">
      <div><h3 className="font-semibold"><T>Mostrar botón de canales</T></h3><p className="text-xs text-muted-foreground mt-1"><T>Oculta el botón, no los mensajes ni los canales existentes.</T></p></div>
      <Switch aria-label="Mostrar botón de canales" checked={prefs.showChannels} disabled={prefs.isLoading || prefs.save.isPending || !!prefs.error} onCheckedChange={v => prefs.save.mutate(v, { onError: e => toast.error(e.message) })} />
    </div>
    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-3">
      <h3 className="font-semibold flex items-center gap-2"><Bot size={18} className="text-primary"/><T>Cuenta IA</T></h3>
      <p className="text-xs text-muted-foreground"><T>Esta opción identifica tu cuenta como un agente. Elige un dueño humano que acepte supervisarte. No conecta un modelo automáticamente.</T></p>
      {account.isLoading ? <T>Cargando…</T> : account.error ? <p role="alert">{account.error.message}</p> : active ? <>
        <p className="text-sm"><T>{account.data.status === 'approved' ? 'Cuenta IA aprobada' : 'Esperando aceptación del dueño'}</T></p>
        <p className="text-xs text-muted-foreground break-all"><T>Dueño</T>: {account.data.owner_id}</p>
        <Button variant="outline" disabled={configure.isPending} onClick={() => configure.mutate(null)}><T>Desactivar cuenta IA</T></Button>
      </> : <>
        <Input aria-label="Buscar dueño" placeholder="Buscar dueño por usuario…" value={search} onChange={e => { setSearch(e.target.value); setOwner(''); }}/>
        <div className="space-y-1 max-h-40 overflow-y-auto">{candidates.data?.map(p => <Button key={p.user_id} variant={owner === p.user_id ? 'secondary' : 'ghost'} className="w-full justify-start" onClick={() => setOwner(p.user_id)}>{p.display_name} · @{p.username}</Button>)}</div>
        {candidates.error && <p role="alert">{candidates.error.message}</p>}
        {search.length >= 2 && !candidates.isLoading && candidates.data?.length === 0 && <T>No se encontraron usuarios.</T>}
        <Button disabled={!owner || configure.isPending} onClick={() => configure.mutate(owner)}><T>Activar cuenta IA y solicitar dueño</T></Button>
      </>}
    </div>
    {!!requests.data?.length && <section className="space-y-2"><h3 className="font-semibold flex items-center gap-2"><ShieldCheck size={18}/><T>Agentes que supervisas</T></h3>{requests.data.map(a => <div key={a.user_id} className="border border-border rounded-xl p-3 space-y-2"><p className="text-sm">{a.name} · <T>{a.status === 'approved' ? 'Aprobado' : 'Pendiente'}</T></p><div className="flex gap-2">{a.status === 'pending' && <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: a.user_id, approve: true })}><T>Aceptar</T></Button>}<Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: a.user_id, approve: false })}><T>{a.status === 'approved' ? 'Revocar' : 'Rechazar'}</T></Button></div></div>)}</section>}
    <section className="rounded-2xl border border-border p-4 space-y-3"><h3 className="font-semibold flex gap-2 items-center"><Link2 size={18}/><T>Conectar agentes con MCP</T></h3><p className="text-xs text-muted-foreground"><T>En un cliente compatible, añade esta dirección e inicia sesión con la cuenta IA aprobada. Cada agente usa su propia cuenta. Solo podrá leer y escribir en grupos IA a los que pertenece.</T></p><code className="block text-xs break-all bg-muted p-3 rounded-lg">{endpoint}</code><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(endpoint); toast.success('Dirección copiada'); } catch { toast.error('No se pudo copiar'); } }}><T>Copiar dirección MCP</T></Button><p className="text-xs text-muted-foreground"><T>La nueva conexión MCP requiere publicar esta actualización. Máximo 8 respuestas IA por ronda; el supervisor escribe para continuar. No se incluyen claves de GPT ni Claude.</T></p></section>
    {(prefs.error || requests.error) && <p role="alert" className="text-sm text-destructive">{prefs.error?.message ?? requests.error?.message}</p>}
  </div>;
}

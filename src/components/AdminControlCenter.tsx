import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowUpRight, Globe2, LockKeyhole, Wrench, Users, MessageSquare, Layers, Video, Radio, ShieldCheck, RefreshCw, Sparkles, Megaphone, Palette } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';

export async function adminRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('admin-actions', { body });
  if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'No se pudo completar la acción');
  return data;
}
export function useAdminOverview() {
  return useQuery({ queryKey: ['admin-control-center'], queryFn: () => adminRequest({ action: 'control_center' }), refetchInterval: 30_000, refetchOnWindowFocus: true });
}
const MODES = [
  { key: 'public', name: 'Público', note: 'Experiencia habitual del sitio', icon: Globe2 },
  { key: 'private', name: 'Privado', note: 'Oculta secciones públicas; conserva chats', icon: LockKeyhole },
  { key: 'maintenance', name: 'Mantenimiento', note: 'Acceso reservado a administradores', icon: Wrench },
];
export default function AdminControlCenter({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const overview = useAdminOverview();
  const cache = useQueryClient();
  const [nextMode, setNextMode] = useState<string | null>(null);
  const updateMode = useMutation({ mutationFn: (mode: string) => adminRequest({ action: 'set_site_mode', mode }), onSuccess: () => { cache.invalidateQueries({ queryKey: ['admin-control-center'] }); toast.success('Modo del sitio actualizado'); }, onError: (error: Error) => toast.error(error.message) });
  const cards = [ ['Usuarios', 'users', Users], ['Verificados', 'verified', ShieldCheck], ['Mensajes', 'msgs', MessageSquare], ['Grupos', 'groups', Layers], ['Videos', 'videos', Video], ['En vivo', 'streams', Radio] ] as const;
  return <div className="space-y-6" data-testid="admin-control-center">
    <section className="relative overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/15 via-card to-accent/10 p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-primary/10 blur-3xl" />
      <p className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-primary"><ShieldCheck size={14} /> Magma · Control de misión</p>
      <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">Tu comunidad. A tu manera.</h3>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">Todo lo importante, en un lugar. Administra tu comunidad o deja que MAGAI te ayude.</p>
      <Button onClick={() => onNavigate('ai')} className="mt-5 gap-2 rounded-xl"><Sparkles size={15} /> Abrir MAGAI <ArrowUpRight size={15} /></Button>
    </section>
    <div className="flex items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Pulso de la comunidad</h3><p className="mt-1 text-[11px] text-muted-foreground">Totales globales · actualización cada 30 segundos</p></div><Button variant="ghost" size="icon" aria-label="Actualizar métricas" onClick={() => overview.refetch()} disabled={overview.isFetching}><RefreshCw size={16} className={overview.isFetching ? 'animate-spin' : ''} /></Button></div>
    {overview.isError && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{overview.error.message} <button className="underline" onClick={() => overview.refetch()}>Reintentar</button></div>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{cards.map(([label, key, Icon], i) => <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .045 }} className="rounded-2xl border border-border bg-card/60 p-4 transition-colors hover:border-primary/30"><div className="mb-4 flex items-center justify-between"><span className="text-xs text-muted-foreground">{label}</span><Icon size={17} className="text-primary/80" /></div><p className="text-3xl font-semibold tracking-tight tabular-nums">{overview.data?.[key]?.toLocaleString() ?? '—'}</p></motion.div>)}</div>
    <section className="rounded-2xl border border-border bg-card/60 p-4 sm:p-5"><h3 className="mb-1 text-sm font-semibold">Modo del sitio</h3><p className="mb-4 text-xs text-muted-foreground">Los cambios se aplican a toda la comunidad.</p><div className="grid gap-2 sm:grid-cols-3">{MODES.map(({ key, name, note, icon: Icon }) => <button key={key} disabled={!overview.data || updateMode.isPending} aria-pressed={overview.data?.mode === key} onClick={() => setNextMode(key)} className={`rounded-xl border p-3 text-left transition disabled:opacity-50 ${overview.data?.mode === key ? 'border-primary/50 bg-primary/10' : 'border-border hover:border-primary/30'}`}><Icon size={18} className="mb-2 text-primary" /><p className="text-xs font-semibold">{name}</p><p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{note}</p></button>)}</div></section>
    <div><h3 className="mb-3 text-sm font-semibold">Accesos rápidos</h3><div className="grid grid-cols-2 gap-2">{([['users', 'Gestionar usuarios', Users], ['announce', 'Lanzar anuncio', Megaphone], ['cms', 'Editar secciones', Layers], ['ui', 'Personalizar sitio', Palette]] as const).map(([key, name, Icon]) => <button key={key} onClick={() => onNavigate(key)} className="flex items-center gap-2 rounded-xl border border-border bg-muted/20 p-3 text-left text-xs transition hover:bg-primary/10"><Icon size={16} className="shrink-0 text-primary" /><span className="flex-1">{name}</span><ArrowUpRight size={13} className="shrink-0 text-muted-foreground" /></button>)}</div></div>
    <AlertDialog open={!!nextMode} onOpenChange={(open) => !open && setNextMode(null)}><AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg"><AlertDialogHeader><AlertDialogTitle>¿Cambiar el modo del sitio?</AlertDialogTitle><AlertDialogDescription>{MODES.find(m => m.key === nextMode)?.note}. Este cambio afecta a todos los usuarios.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => nextMode && updateMode.mutate(nextMode)}>Aplicar cambio</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}

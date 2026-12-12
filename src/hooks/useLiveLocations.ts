import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { shareIsActive, validCoordinates, type LivePoint } from '@/lib/liveLocation';

type Share = { id: string; user_id: string; active: boolean; expires_at: string | null };
/** Database events enforce the conversation/group ownership policies for coordinates. */
export function useLiveLocations(conversationId?: string, groupId?: string, enabled = true, shareId?: string) {
  const [shares, setShares] = useState<Share[]>([]);
  const [live, setLive] = useState<Record<string, LivePoint>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadShares = useCallback(async () => {
    if (!enabled || (!conversationId && !groupId && !shareId)) return;
    let q = supabase.from('location_shares').select('id,user_id,active,expires_at');
    q = conversationId ? q.eq('conversation_id', conversationId) : groupId ? q.eq('group_id', groupId) : q.eq('id', shareId!);
    const result = await q;
    if (result.error) { setError(result.error.message); setLoading(false); return; }
    setError(null); setShares((result.data ?? []).filter(s => shareIsActive(s))); setLoading(false);
  }, [conversationId, groupId, shareId, enabled]);
  useEffect(() => {
    setShares([]); setLive({}); setLoading(true);
    if (!enabled) return;
    void loadShares();
    const filter = conversationId ? `conversation_id=eq.${conversationId}` : groupId ? `group_id=eq.${groupId}` : shareId ? `id=eq.${shareId}` : null;
    if (!filter) { setLoading(false); return; }
    const ch = supabase.channel(`loc-shares-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'location_shares', filter }, loadShares)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'location_shares', filter }, loadShares)
      .subscribe(status => { if (status === 'SUBSCRIBED') void loadShares(); });
    return () => { void supabase.removeChannel(ch); };
  }, [loadShares, conversationId, groupId, shareId, enabled]);
  const ids = shares.map(s => s.id).sort().join(',');
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const byId = new Map(shares.map(s => [s.id, s]));
    setLive(prev => Object.fromEntries(Object.entries(prev).filter(([,p]) => p.shareId && byId.has(p.shareId))));
    const apply = (p: { share_id: string; lat: number; lng: number; accuracy: number | null; created_at: string }) => {
      const s = byId.get(p.share_id);
      if (!alive || !s || !shareIsActive(s) || !validCoordinates(p.lat,p.lng)) return;
      const point: LivePoint = { uid: s.user_id, shareId: s.id, lat:p.lat,lng:p.lng,acc:p.accuracy,ts:Date.parse(p.created_at),expires:s.expires_at };
      setLive(prev => prev[point.uid]?.ts > point.ts ? prev : {...prev,[point.uid]:point});
    };
    const refresh = async () => {
      await Promise.all(shares.map(async s => {
        const {data,error:e} = await supabase.from('location_pings').select('share_id,lat,lng,accuracy,created_at').eq('share_id',s.id).order('created_at',{ascending:false}).limit(1).maybeSingle();
        if (alive && e) setError(e.message);
        if (data) apply(data);
      }));
    };
    if (!shares.length) return;
    const ch = supabase.channel(`loc-pings-${crypto.randomUUID()}`);
    shares.forEach(s => ch.on('postgres_changes', {event:'INSERT',schema:'public',table:'location_pings',filter:`share_id=eq.${s.id}`}, ({new:p}) => apply(p as any)));
    void refresh();
    ch.subscribe(status => { if (status === 'SUBSCRIBED') void refresh(); });
    const visible = () => { if (document.visibilityState === 'visible') { void refresh(); void loadShares(); } };
    document.addEventListener('visibilitychange',visible);
    return () => { alive=false; void supabase.removeChannel(ch); document.removeEventListener('visibilitychange',visible); };
  // Share metadata changes also need a refreshed expiry.
  }, [ids, shares, enabled, loadShares]);
  useEffect(() => {
    if (!enabled || !shares.length) return;
    const expiry = shares.map(s => s.expires_at ? Date.parse(s.expires_at) : Infinity).filter(t=>t>Date.now()).sort()[0];
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(() => void loadShares(), Math.min(2147483647, expiry-Date.now()+20));
    return () => clearTimeout(timer);
  },[shares,enabled,loadShares]);
  return { live, error, loading, refresh:loadShares };
}

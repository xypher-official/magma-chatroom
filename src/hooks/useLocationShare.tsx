import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
export type LocationDuration = '15m' | '1h' | '8h' | 'until_stop';
const minutesFor = (d:LocationDuration) => ({'15m':15,'1h':60,'8h':480,'until_stop':null})[d];
export const useLocationShare = (myUserId?:string) => {
  const [activeShareId,setActiveShareId] = useState<string|null>(null);
  const [sharing,setSharing] = useState(false);
  const idRef = useRef<string|null>(null);
  const watch = useRef<number|null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const pending = useRef<ReturnType<typeof setTimeout>|null>(null);
  const cleanup = useCallback(() => {
    if(watch.current!==null) navigator.geolocation.clearWatch(watch.current);
    watch.current=null;
    if(timer.current) clearTimeout(timer.current);
    if(pending.current) clearTimeout(pending.current);
    timer.current=null;pending.current=null;
  },[]);
  const stop = useCallback(async () => {
    const id=idRef.current; idRef.current=null; cleanup();setSharing(false);setActiveShareId(null);
    if(id) { const {error}=await supabase.from('location_shares').update({active:false}).eq('id',id); if(error) toast.error(error.message); }
  },[cleanup]);
  const start = useCallback(async (opts:{duration:LocationDuration;conversationId?:string;groupId?:string}) => {
    if(!myUserId || idRef.current) return idRef.current;
    if(!navigator.geolocation) {toast.error('Este dispositivo no admite ubicación.');return null;}
    if(!opts.conversationId&&!opts.groupId) {toast.error('Abre un chat o grupo antes de compartir.');return null;}
    setSharing(true);
    try {
      const pos=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,maximumAge:0,timeout:20000}));
      const minutes=minutesFor(opts.duration);
      const expires=minutes ? new Date(Date.now()+minutes*60000).toISOString():null;
      const {data,error}=await supabase.from('location_shares').insert({user_id:myUserId,conversation_id:opts.conversationId??null,group_id:opts.groupId??null,expires_at:expires,active:true}).select('id').single();
      if(error||!data) throw error??new Error('No se pudo compartir.');
      idRef.current=data.id;setActiveShareId(data.id);
      let lastWrite=0;let latest=pos;let writing=false;
      const write=async()=>{
        if(idRef.current!==data.id||writing) return;
        writing=true;const sample=latest;
        const {error:e}=await supabase.from('location_pings').insert({share_id:data.id,lat:sample.coords.latitude,lng:sample.coords.longitude,accuracy:sample.coords.accuracy});
        writing=false;lastWrite=Date.now();if(e) throw e;
      };
      await write();
      const onPosition=(p:GeolocationPosition)=>{
        latest=p;if(pending.current)clearTimeout(pending.current);
        pending.current=setTimeout(()=>{void write().catch(e=>toast.error(e.message));},Math.max(0,3000-(Date.now()-lastWrite)));
      };
      watch.current=navigator.geolocation.watchPosition(onPosition,e=>{toast.error(e.message);if(e.code===1)void stop();},{enableHighAccuracy:true,maximumAge:0,timeout:20000});
      if(minutes)timer.current=setTimeout(()=>void stop(),minutes*60000);
      return data.id;
    } catch(e:any) { await stop();toast.error(e?.message??'Permite el acceso a tu ubicación.');return null; }
  },[myUserId,stop]);
  useEffect(()=>()=>{const id=idRef.current;idRef.current=null;cleanup();if(id)void supabase.from('location_shares').update({active:false}).eq('id',id).then(()=>{});},[cleanup]);
  return {sharing,activeShareId,start,stop};
};

import { useEffect, useRef } from 'react';
import { MapPin, Maximize2, Radio } from 'lucide-react';
import { motion } from 'framer-motion';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useLiveLocations } from '@/hooks/useLiveLocations';
import T from './T';
interface Props { url:string;isOwn:boolean;onOpen:()=>void; }
const LocationMessageCard = ({url,isOwn,onOpen}:Props) => {
  const shareId=url.split('/share/loc/')[1]?.split(/[?#]/)[0];
  const {live,loading,error}=useLiveLocations(undefined,undefined,!!shareId,shareId);
  const point=Object.values(live)[0];
  const box=useRef<HTMLDivElement>(null);const map=useRef<L.Map|null>(null);const pin=useRef<L.Marker|null>(null);
  useEffect(()=>{
    if(!box.current) return;
    const m=L.map(box.current,{zoomControl:false,attributionControl:true,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,touchZoom:false,boxZoom:false,keyboard:false}).setView([20,-40],2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',className:'magma-dark-tiles',maxZoom:19}).addTo(m);
    map.current=m;const ro=new ResizeObserver(()=>m.invalidateSize());ro.observe(box.current);
    return()=>{ro.disconnect();m.remove();map.current=null;pin.current=null;};
  },[]);
  useEffect(()=>{if(!point||!map.current)return;map.current.setView([point.lat,point.lng],15);if(pin.current)pin.current.setLatLng([point.lat,point.lng]);else pin.current=L.marker([point.lat,point.lng],{icon:L.divIcon({className:'',html:'<span class="location-preview-pin"></span>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(map.current);},[point]);
  return <motion.button type="button" aria-label="Abrir mapa de ubicación" whileTap={{scale:0.98}} onClick={onOpen} className="block w-64 max-w-full mb-1 rounded-2xl overflow-hidden border border-border/40 text-left bg-card text-foreground shadow-lg">
    <div className="relative h-36 overflow-hidden"><div ref={box} className="absolute inset-0 pointer-events-none" />
      <span className="absolute top-2 left-2 z-[500] flex gap-1 items-center rounded-full bg-card/90 px-2 py-1 text-[10px] font-semibold"><Radio size={11} className="text-accent"/><T>{point ? 'Ubicación compartida' : loading ? 'Cargando mapa…' : 'Ubicación finalizada'}</T></span>
      {!point&&<span className="absolute inset-0 z-[400] flex items-center justify-center"><MapPin size={30} className="text-primary"/></span>}
      <span className="absolute bottom-2 right-2 z-[500] p-2 rounded-full bg-card/90"><Maximize2 size={15}/></span>
    </div>
    <div className={`px-3 py-3 ${isOwn?'bg-primary/5':'bg-muted/30'}`}><p className="text-xs font-semibold"><T>Ubicación en tiempo real</T></p><p className="text-[11px] text-muted-foreground mt-1"><T>{error?'Abre el mapa para reintentar':'Toca para abrir a pantalla completa'}</T></p></div>
  </motion.button>;
};
export default LocationMessageCard;

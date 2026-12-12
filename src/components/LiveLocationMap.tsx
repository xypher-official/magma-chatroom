import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { X, Navigation, Square, LocateFixed, Users, Radio, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLiveLocations } from "@/hooks/useLiveLocations";
import { locationDistanceKm, type LivePoint } from "@/lib/liveLocation";

interface Props {
  open: boolean; onClose: () => void; myUserId: string;
  conversationId?: string; groupId?: string; contactName?: string;
  mySharing?: boolean; onStopMine?: () => void;
}
type Live = LivePoint;
type Prof = { name: string; avatar?: string | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const avatarIcon = (p: Prof | undefined, isMe: boolean, heading?: number | null) => {
  const ring = isMe ? "#f97316" : "#38bdf8";
  const initial = esc((p?.name ?? "?").charAt(0).toUpperCase());
  const inner = p?.avatar
    ? `<img src="${esc(p.avatar)}" style="width:100%;height:100%;object-fit:cover;border-radius:9999px"/>`
    : `<div style="width:100%;height:100%;border-radius:9999px;display:flex;align-items:center;justify-content:center;font:700 16px system-ui;color:#fff;background:linear-gradient(135deg,${ring},#7c2d12)">${initial}</div>`;
  const arrow = heading != null && !Number.isNaN(heading)
    ? `<div style="position:absolute;left:50%;top:-10px;transform:translateX(-50%) rotate(${heading}deg);transform-origin:50% 33px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid ${ring}"></div>` : "";
  return L.divIcon({
    className: "",
    html: `<div class="magma-loc-pin" style="--ring:${ring}">
      <span class="magma-loc-wave"></span><span class="magma-loc-wave d2"></span>
      ${arrow}
      <div style="position:relative;width:44px;height:44px;border-radius:9999px;padding:3px;background:${ring};box-shadow:0 6px 20px ${ring}88">${inner}</div>
    </div>`,
    iconSize: [44, 44], iconAnchor: [22, 22],
  });
};

const distKm = (a: Live, b: Live) => {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const fmtDist = (km: number) => km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`;
const ago = (ts: number, now: number) => { const s = Math.max(0, Math.round((now - ts) / 1000)); return s < 5 ? "ahora" : s < 60 ? `hace ${s}s` : `hace ${Math.round(s / 60)} min`; };
const left = (iso: string | null | undefined, now: number) => {
  if (!iso) return "Hasta que se detenga";
  const m = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
  return m >= 60 ? `Termina en ${Math.floor(m / 60)} h ${m % 60} min` : `Termina en ${m} min`;
};

const LiveLocationMap = ({ open, onClose, myUserId, conversationId, groupId, contactName, mySharing, onStopMine }: Props) => {
  const scope = conversationId ?? groupId;
  const { live: remote, error: locationError } = useLiveLocations(conversationId, groupId, open);
  const [own, setOwn] = useState<Live | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const live = { ...remote, ...(own ? { [myUserId]: { ...own, expires: remote[myUserId]?.expires } } : {}) };
  const [profs, setProfs] = useState<Record<string, Prof>>({});
  const [now, setNow] = useState(Date.now());
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markers = useRef<Record<string, { m: L.Marker; c: L.Circle; key: string }>>({});
  const fitted = useRef(0);

  useEffect(() => {
    if (!open) return;
    setOwn(null); setGeoError(null);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [open, scope]);

  // My own position always, even when not sharing.
  useEffect(() => {
    if (!open || !navigator.geolocation) return;
    const set = (p: GeolocationPosition) => setOwn({ uid: myUserId, lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, heading: p.coords.heading, speed: p.coords.speed, ts: Date.now() });
    navigator.geolocation.getCurrentPosition(set, e => setGeoError(e.message), { maximumAge: 60000, timeout: 10000 });
    const id = navigator.geolocation.watchPosition(set, e => setGeoError(e.message), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, myUserId]);

  const uids = Object.keys(live).sort().join(",");
  useEffect(() => {
    if (!uids) return;
    const ids = uids.split(",").filter((u) => !profs[u]);
    if (!ids.length) return;
    supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", ids).then(({ data }) => {
      const m: Record<string, Prof> = {};
      data?.forEach((p: any) => { m[p.user_id] = { name: p.display_name, avatar: p.avatar_url }; });
      setProfs((o) => ({ ...o, ...m }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uids]);

  // Create map.
  useEffect(() => {
    if (!open) return;
    let ro: ResizeObserver | null = null;
    const t = setTimeout(() => {
      const el = boxRef.current;
      if (!el || mapRef.current) return;
      const map = L.map(el, { zoomControl: false, attributionControl: true, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 180, wheelDebounceTime: 80 }).setView([20, -40], 3);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap", className: "magma-dark-tiles" }).addTo(map);
      mapRef.current = map; fitted.current = 0; markers.current = {}; setMapReady(true);
      ro = new ResizeObserver(() => map.invalidateSize()); ro.observe(el);
      [50, 300, 800].forEach((ms) => setTimeout(() => map.invalidateSize(), ms));
    }, 30);
    return () => { clearTimeout(t); ro?.disconnect(); mapRef.current?.remove(); mapRef.current = null; markers.current = {}; setMapReady(false); };
  }, [open]);

  const points = Object.values(live).filter(p => !p.expires || Date.parse(p.expires) > now);
  const fit = (animate = true) => {
    const map = mapRef.current; if (!map || !points.length) return;
    if (points.length === 1) map.flyTo([points[0].lat, points[0].lng], 16, { duration: animate ? 1 : 0 });
    else map.flyToBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [80, 80], maxZoom: 17, duration: animate ? 1 : 0 });
  };
  const flyTo = (p?: Live) => p && mapRef.current?.flyTo([p.lat, p.lng], 17, { duration: 0.9 });

  // Smoothly move markers.
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    for (const p of points) {
      const isMe = p.uid === myUserId;
      const iconKey = `${profs[p.uid]?.avatar ?? ""}|${profs[p.uid]?.name ?? ""}|${Math.round((p.heading ?? -1) / 15)}`;
      const ex = markers.current[p.uid];
      if (!ex) {
        const c = L.circle([p.lat, p.lng], { radius: p.acc ?? 0, color: isMe ? "#f97316" : "#38bdf8", fillOpacity: 0.12, weight: 1 }).addTo(map);
        const m = L.marker([p.lat, p.lng], { icon: avatarIcon(profs[p.uid], isMe, p.heading) }).addTo(map);
        markers.current[p.uid] = { m, c, key: iconKey };
      } else {
        ex.m.setLatLng([p.lat, p.lng]); ex.c.setLatLng([p.lat, p.lng]); ex.c.setRadius(p.acc ?? 0);
        if (ex.key !== iconKey) { ex.m.setIcon(avatarIcon(profs[p.uid], isMe, p.heading)); ex.key = iconKey; }
      }
    }
    for (const uid of Object.keys(markers.current)) if (!live[uid]) { markers.current[uid].m.remove(); markers.current[uid].c.remove(); delete markers.current[uid]; }
    if (points.length && fitted.current !== points.length) { fitted.current = points.length; fit(fitted.current > 1); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remote, own, profs, mapReady, now]);

  const me = live[myUserId];
  const others = useMemo(() => points.filter((p) => p.uid !== myUserId), [points, myUserId]);
  const nameOf = (uid: string) => (uid === myUserId ? "Tú" : profs[uid]?.name ?? contactName ?? "Contacto");

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[95] bg-background overflow-hidden" style={{ height: "100dvh" }}>
          <div ref={boxRef} className="absolute inset-0 z-0 bg-card" />
          <div className="pointer-events-none absolute inset-0 z-[400] bg-[radial-gradient(ellipse_at_top,transparent_40%,rgba(18,8,6,0.55))]" />

          {/* Top bar */}
          <motion.div initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 22 }}
            className="absolute top-0 inset-x-0 z-[1000] px-3 flex items-center gap-2"
            style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
            <button onClick={onClose} aria-label="Cerrar mapa"
              className="w-11 h-11 shrink-0 rounded-full glass-panel-strong text-foreground flex items-center justify-center shadow-lg active:scale-90 transition"><X size={22} /></button>
            <div className="flex-1 min-w-0 glass-panel-strong rounded-2xl px-4 py-2 shadow-lg max-w-md">
              <p className="font-bold text-sm text-foreground flex items-center gap-2">
                <span className="relative flex w-2.5 h-2.5"><span className="absolute inset-0 rounded-full bg-accent animate-ping" /><span className="relative w-2.5 h-2.5 rounded-full bg-accent" /></span>
                Ubicación en tiempo real
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {others.length ? `${others.length === 1 ? nameOf(others[0].uid) : `${others.length} personas`} · en vivo` : `Esperando a ${contactName ?? "la otra persona"}…`}
              </p>
            </div>
          </motion.div>

          {/* Right controls */}
          <div className="absolute right-3 z-[1000] flex flex-col gap-2" style={{ top: "calc(max(0.75rem, env(safe-area-inset-top)) + 64px)" }}>
            <button onClick={() => mapRef.current?.zoomIn()} aria-label="Acercar" className="w-11 h-11 rounded-full glass-panel-strong text-foreground text-xl font-bold shadow-lg active:scale-90 transition">+</button>
            <button onClick={() => mapRef.current?.zoomOut()} aria-label="Alejar" className="w-11 h-11 rounded-full glass-panel-strong text-foreground text-xl font-bold shadow-lg active:scale-90 transition">−</button>
            <button onClick={() => flyTo(me)} aria-label="Ir a mí" className="w-11 h-11 rounded-full glass-panel-strong text-primary flex items-center justify-center shadow-lg active:scale-90 transition"><LocateFixed size={20} /></button>
            <button onClick={() => fit()} aria-label="Ver a todos" className="w-11 h-11 rounded-full glass-panel-strong text-accent flex items-center justify-center shadow-lg active:scale-90 transition"><Users size={19} /></button>
          </div>

          {points.length === 0 && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[1000] px-4 py-2 rounded-full glass-panel-strong text-sm text-foreground flex items-center gap-2">
              <Navigation size={14} className="text-primary animate-pulse" /> Buscando ubicaciones…
            </div>
          )}

          {(locationError || geoError) && <div role="status" className="absolute left-3 right-16 top-24 z-[1000] rounded-2xl bg-card border border-border p-3 text-xs text-muted-foreground">{locationError ? "No pudimos cargar la ubicación compartida. Reabre el mapa para reintentar." : "Tu ubicación no está disponible. Puedes ver la del contacto sin compartir la tuya."}</div>}
          {/* Bottom sheet */}
          <motion.div initial={{ y: 200 }} animate={{ y: 0 }} transition={{ type: "spring", damping: 24, delay: 0.1 }}
            className="absolute bottom-0 inset-x-0 z-[1000] mx-auto w-full sm:max-w-md sm:mb-4 sm:rounded-3xl rounded-t-3xl glass-panel-strong border border-primary/20 shadow-2xl"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
            <div className="w-10 h-1 rounded-full bg-muted-foreground/40 mx-auto mt-2 mb-2" />
            <div className="px-4 max-h-[38dvh] overflow-y-auto space-y-1.5">
              {(others.length ? others : []).concat(me ? [me] : []).map((p) => {
                const isMe = p.uid === myUserId;
                const pr = profs[p.uid];
                return (
                  <button key={p.uid} onClick={() => flyTo(p)} className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-muted/40 active:scale-[0.98] transition text-left">
                    <div className={`w-11 h-11 shrink-0 rounded-full p-[2px] ${isMe ? "bg-primary" : "bg-accent"}`}>
                      {pr?.avatar ? <img src={pr.avatar} alt="" className="w-full h-full rounded-full object-cover" />
                        : <div className="w-full h-full rounded-full magma-gradient flex items-center justify-center font-bold text-primary-foreground">{nameOf(p.uid).charAt(0)}</div>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{nameOf(p.uid)}</p>
                      <p className="text-xs text-muted-foreground truncate flex items-center gap-1">
                        <Radio size={11} className={now - p.ts < 15000 ? "text-accent" : "text-muted-foreground"} />
                        {ago(p.ts, now)}
                        {p.speed != null && p.speed > 0.8 ? ` · ${Math.round(p.speed * 3.6)} km/h` : ""}
                        {!isMe && p.expires !== undefined && <><Clock size={11} className="ml-1" /> {left(p.expires, now)}</>}
                      </p>
                    </div>
                    {!isMe && me && <span className="text-xs font-bold text-primary whitespace-nowrap">{fmtDist(locationDistanceKm(me, p))}</span>}
                  </button>
                );
              })}
            </div>
            {mySharing && onStopMine && (
              <div className="px-4 pt-2">
                <button onClick={onStopMine}
                  className="w-full h-12 rounded-2xl bg-destructive/90 text-destructive-foreground text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition">
                  <Square size={12} fill="currentColor" /> Dejar de compartir mi ubicación
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
export default LiveLocationMap;

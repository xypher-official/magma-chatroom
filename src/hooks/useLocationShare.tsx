import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";

export type LocationDuration = "15m" | "1h" | "8h" | "until_stop";

const minutesFor = (d: LocationDuration): number | null => {
  if (d === "15m") return 15;
  if (d === "1h") return 60;
  if (d === "8h") return 480;
  return null;
};

/** Channel name shared by sender and map viewers for instant (non-DB) position updates. */
export const liveLocChannel = (scope: string) => `loc-live-${scope}`;

export const useLocationShare = (myUserId?: string) => {
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const beatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chanRef = useRef<RealtimeChannel | null>(null);
  const shareRef = useRef<string | null>(null);

  const cleanup = () => {
    if (watchIdRef.current !== null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null; }
    if (beatRef.current) { clearInterval(beatRef.current); beatRef.current = null; }
    if (chanRef.current) { supabase.removeChannel(chanRef.current); chanRef.current = null; }
  };

  const stop = useCallback(async () => {
    const id = shareRef.current ?? activeShareId;
    chanRef.current?.send({ type: "broadcast", event: "stop", payload: { share_id: id, user_id: myUserId } });
    cleanup();
    if (id) await supabase.from("location_shares").update({ active: false }).eq("id", id);
    shareRef.current = null;
    setActiveShareId(null);
    setSharing(false);
  }, [activeShareId, myUserId]);

  const start = useCallback(async (opts: { duration: LocationDuration; conversationId?: string; groupId?: string }) => {
    if (!myUserId) return null;
    if (!navigator.geolocation) { toast.error("Geolocation not supported"); return null; }
    setSharing(true);
    const minutes = minutesFor(opts.duration);
    const expires = minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : null;

    const { data, error } = await supabase.from("location_shares").insert({
      user_id: myUserId, conversation_id: opts.conversationId ?? null, group_id: opts.groupId ?? null,
      expires_at: expires, active: true,
    }).select("id").single();
    if (error || !data) { toast.error(error?.message ?? "Share failed"); setSharing(false); return null; }
    setActiveShareId(data.id);
    shareRef.current = data.id;

    const scope = opts.conversationId ?? opts.groupId;
    if (scope) {
      chanRef.current = supabase.channel(liveLocChannel(scope), { config: { broadcast: { self: false } } });
      chanRef.current.subscribe();
    }

    let last: { lat: number; lng: number; acc: number; heading: number | null; speed: number | null } | null = null;
    let lastDb = 0;
    const emit = () => {
      if (!last) return;
      chanRef.current?.send({ type: "broadcast", event: "pos", payload: { share_id: data.id, user_id: myUserId, ...last, ts: Date.now(), expires_at: expires } });
    };
    const onPos = async (pos: GeolocationPosition) => {
      last = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, heading: pos.coords.heading, speed: pos.coords.speed };
      emit();
      // Persist at most every 10 s so late viewers see the latest spot.
      if (Date.now() - lastDb > 10_000) {
        lastDb = Date.now();
        try {
          await supabase.from("location_pings").insert({ share_id: data.id, lat: last.lat, lng: last.lng, accuracy: last.acc });
        } catch (e) { console.warn(e); }
      }
    };
    navigator.geolocation.getCurrentPosition(onPos, () => {}, { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 });
    watchIdRef.current = navigator.geolocation.watchPosition(onPos, (err) => toast.error(err.message),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    // Heartbeat: browsers only fire watchPosition on movement, so re-emit every 4 s.
    beatRef.current = setInterval(emit, 4000);

    if (minutes) setTimeout(() => { stop(); }, minutes * 60_000);
    return data.id;
  }, [myUserId, stop]);

  useEffect(() => () => cleanup(), []);

  return { sharing, activeShareId, start, stop };
};

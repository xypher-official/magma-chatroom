import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Real online status via Realtime Presence: a user is online only while they have the app open. */
export function useOnlineUsers(userId: string | undefined) {
  const [online, setOnline] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!userId) return;
    const ch = supabase.channel("online-users", { config: { presence: { key: userId } } });
    const sync = () => setOnline(new Set(Object.keys(ch.presenceState())));
    ch.on("presence", { event: "sync" }, sync)
      .on("presence", { event: "join" }, sync)
      .on("presence", { event: "leave" }, sync)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await ch.track({ at: Date.now() });
      });
    const onVis = () => {
      if (document.visibilityState === "visible") ch.track({ at: Date.now() });
      else ch.untrack();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); supabase.removeChannel(ch); };
  }, [userId]);
  return online;
}

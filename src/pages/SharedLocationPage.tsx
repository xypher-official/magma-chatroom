import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Lock, User as UserIcon, Eye, EyeOff, Shield, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import LavaParticles from "@/components/LavaParticles";
import { useLocationShare } from "@/hooks/useLocationShare";
import LiveLocationMap from "@/components/LiveLocationMap";

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const meIcon = L.divIcon({
  className: "",
  html: `<div style="width:24px;height:24px;border-radius:9999px;background:linear-gradient(135deg,#f97316,#ef4444);border:3px solid white;box-shadow:0 0 14px rgba(249,115,22,0.8)"></div>`,
  iconSize: [24, 24], iconAnchor: [12, 12],
});
const themIcon = L.divIcon({
  className: "",
  html: `<div style="width:24px;height:24px;border-radius:9999px;background:linear-gradient(135deg,#06b6d4,#3b82f6);border:3px solid white;box-shadow:0 0 14px rgba(59,130,246,0.8)"></div>`,
  iconSize: [24, 24], iconAnchor: [12, 12],
});

const usernameToEmail = (u: string) =>
  `${u.toLowerCase().replace(/[^a-z0-9_]/g, "")}@magmachat.local`;

type Stage = "loading" | "login" | "confirm" | "map";

interface Ping { lat: number; lng: number; accuracy?: number | null; created_at: string }

const SharedLocationPage = () => {
  const { shareId } = useParams();
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>("loading");
  const [sharerProfile, setSharerProfile] = useState<any>(null);
  const [myProfile, setMyProfile] = useState<any>(null);
  const [myUserId, setMyUserId] = useState<string | null>(null);

  // login form
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  // map data
  const [pings, setPings] = useState<{ uid: string; name: string; isMe: boolean; lat: number; lng: number; acc?: number | null }[]>([]);
  const [scope, setScope] = useState<{conversationId?:string;groupId?:string}>({});
  const [shareError, setShareError] = useState<string | null>(null);

  // Load sharer profile (public)
  useEffect(() => {
    if (!shareId) { setStage("login"); return; }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        const session = data?.session;
        if (!session) { setStage("login"); return; }
        setMyUserId(session.user.id);
        await afterLogin(session.user.id);
      } catch (e) {
        console.error("share boot error", e);
        if (!cancelled) setStage("login");
      }
    })();
    // Hard safety: never get stuck on the spinner for more than 6s
    const safety = setTimeout(() => {
      setStage((s) => (s === "loading" ? "login" : s));
    }, 6000);
    return () => { cancelled = true; clearTimeout(safety); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareId]);

  const afterLogin = async (uid: string) => {
    try {
      const { data: share, error } = await supabase
        .from("location_shares")
        .select("user_id, active, conversation_id, group_id")
        .eq("id", shareId!)
        .maybeSingle();
      if (error) { setShareError("No pudimos cargar esta ubicación. Vuelve a abrir el enlace."); setStage("confirm"); return; }
      if (!share) { setShareError("Este enlace no está disponible o no perteneces a este chat."); setStage("confirm"); return; }
      if (!share.active) { setShareError("Esta ubicación ya no se está compartiendo."); setStage("confirm"); return; }
      setScope({conversationId:share.conversation_id ?? undefined,groupId:share.group_id ?? undefined});
      const { data: me } = await supabase.from("profiles")
        .select("user_id, display_name, username, avatar_initials, avatar_url")
        .eq("user_id", uid).maybeSingle();
      setMyProfile(me);
      if (!share) {
        // RLS may hide it (viewer not in conversation). Still show confirm with generic sharer.
        setSharerProfile({ display_name: "alguien", username: "?", avatar_initials: "??" });
        setStage("confirm");
        return;
      }
      const { data: sharer } = await supabase.from("profiles")
        .select("user_id, display_name, username, avatar_initials, avatar_url, is_verified")
        .eq("user_id", share.user_id).maybeSingle();
      setSharerProfile(sharer ?? { display_name: "alguien", username: "?", avatar_initials: "??" });
      setStage("confirm");
    } catch (e) {
      console.error("afterLogin error", e);
      setStage("confirm");
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const email = usernameToEmail(username.trim());
      const { error, data } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) {
        setMyUserId(data.user.id);
        await afterLogin(data.user.id);
      }
    } catch (err: any) {
      toast.error(err.message ?? "Login failed");
    } finally { setLoading(false); }
  };

  const confirmIdentity = async () => { if (!shareError) setStage("map"); };

  if (stage === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
        <LavaParticles />
        <motion.div animate={{ scale: [1, 1.2, 1], rotate: [0, 360] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="w-16 h-16 rounded-full magma-gradient flex items-center justify-center">
          <MapPin className="text-white" size={28} />
        </motion.div>
      </div>
    );
  }

  if (stage === "login") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-background relative overflow-hidden">
        <LavaParticles />
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md glass-panel-strong rounded-3xl p-7 border border-primary/20 relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-2xl magma-gradient flex items-center justify-center magma-glow-sm">
              <MapPin className="text-white" size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold magma-gradient-text">Live location</h1>
              <p className="text-xs text-muted-foreground">Inicia sesión para ver la ubicación</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
            Alguien compartió su ubicación contigo. Para protegerla,
            necesitas iniciar sesión en tu cuenta de Magma Chat Room.
          </p>
          <form onSubmit={handleLogin} className="space-y-3">
            <div className="relative">
              <UserIcon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={username} onChange={(e) => setUsername(e.target.value)}
                required autoComplete="username" placeholder="Nickname"
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" />
            </div>
            <div className="relative">
              <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input type={showPwd ? "text" : "password"} value={password}
                onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password"
                placeholder="Contraseña"
                className="w-full pl-11 pr-11 py-3.5 rounded-2xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" />
              <button type="button" onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
                {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <button type="submit" disabled={loading}
              className="w-full py-3.5 rounded-2xl magma-gradient text-primary-foreground font-bold magma-glow disabled:opacity-60">
              {loading ? "..." : "Entrar"}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  if (shareError) return <div className="min-h-dvh bg-background flex flex-col items-center justify-center gap-4 p-6"><MapPin className="text-primary" size={36}/><p role="alert" className="text-center text-muted-foreground">{shareError}</p><button className="rounded-xl bg-primary px-4 py-3 text-primary-foreground" onClick={() => navigate('/')}>Volver a los chats</button></div>;
  if (stage === "confirm") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-background relative overflow-hidden">
        <LavaParticles />
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md glass-panel-strong rounded-3xl p-8 border border-primary/20 text-center relative z-10">
          <div className="flex items-center justify-center gap-2 mb-5">
            <Shield className="text-primary" size={18} />
            <h2 className="text-lg font-bold magma-gradient-text">Is this you?</h2>
          </div>
          <motion.div animate={{ scale: [1, 1.05, 1] }} transition={{ duration: 2, repeat: Infinity }}
            className="w-28 h-28 mx-auto rounded-full magma-gradient p-1 mb-4 magma-glow">
            <div className="w-full h-full rounded-full bg-card flex items-center justify-center text-3xl font-bold magma-gradient-text overflow-hidden">
              {myProfile?.avatar_url
                ? <img src={myProfile.avatar_url} alt="" className="w-full h-full object-cover rounded-full" />
                : (myProfile?.avatar_initials ?? "??")}
            </div>
          </motion.div>
          <p className="text-xl font-bold text-foreground">{myProfile?.display_name}</p>
          <p className="text-sm text-muted-foreground">@{myProfile?.username}</p>
          <p className="mt-5 text-xs text-muted-foreground leading-relaxed">
            Por seguridad, confirma que esta es tu cuenta antes de ver la
            ubicación de <span className="font-semibold text-foreground">{sharerProfile?.display_name}</span>.
          </p>
          <div className="flex gap-2 mt-6">
            <button onClick={async () => { await supabase.auth.signOut(); setStage("login"); }}
              className="flex-1 py-3 rounded-xl bg-muted text-foreground font-medium hover:bg-muted/70 text-sm">
              No, no soy yo
            </button>
            <button onClick={confirmIdentity}
              className="flex-1 py-3 rounded-xl magma-gradient text-primary-foreground font-bold magma-glow-sm flex items-center justify-center gap-2 text-sm">
              <CheckCircle2 size={16} /> Sí, soy yo
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return <LiveLocationMap open myUserId={myUserId!} conversationId={scope.conversationId} groupId={scope.groupId} contactName={sharerProfile?.display_name} onClose={() => navigate('/')} />;
};
export default SharedLocationPage;

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Crown, Check, Image as ImageIcon, Loader2, Upload, Bot, Palette, CalendarClock, Gift, Star } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import LavaParticles from "@/components/LavaParticles";
import { supabase } from "@/integrations/supabase/client";
import { usePlus, startCheckout, openPortal } from "@/hooks/usePlus";

export const WALLPAPER_PRESETS = [
  "linear-gradient(160deg,#1a0500 0%,#7a1400 55%,#ff6a00 100%)",
  "linear-gradient(160deg,#050816 0%,#1e1b4b 50%,#0ea5e9 100%)",
  "linear-gradient(160deg,#021a0f 0%,#065f46 60%,#34d399 100%)",
  "linear-gradient(160deg,#1a0012 0%,#831843 55%,#f472b6 100%)",
  "radial-gradient(circle at 30% 20%,#ffb347 0%,#b91c1c 45%,#0a0a0a 100%)",
  "linear-gradient(160deg,#0a0a0a 0%,#262626 100%)",
];

export const CHRISTMAS_WALLPAPERS = [
  "radial-gradient(circle at 20% 15%,#fff8 0 2px,transparent 3px),radial-gradient(circle at 70% 40%,#fff6 0 2px,transparent 3px),linear-gradient(170deg,#04170d 0%,#0b3d24 55%,#b91c1c 100%)",
  "radial-gradient(circle at 50% 30%,#fde68a 0%,#b45309 25%,#450a0a 70%,#0a0a0a 100%)",
  "linear-gradient(160deg,#7f1d1d 0%,#dc2626 45%,#14532d 100%)",
  "radial-gradient(circle at 30% 80%,#ffffff22 0%,transparent 40%),linear-gradient(180deg,#0c1a3a 0%,#1e3a8a 60%,#e0f2fe 100%)",
  "repeating-linear-gradient(45deg,#991b1b 0 18px,#f8fafc 18px 36px)",
  "linear-gradient(160deg,#052e16 0%,#166534 50%,#facc15 100%)",
];
const BUBBLE_COLORS = ["#ff6a00", "#dc2626", "#16a34a", "#eab308", "#0ea5e9", "#a855f7", "#ec4899", "#f8fafc"];
const MOODS = ["🎄 Navideño", "😎 Relajado", "🔥 Activo", "💼 Ocupado", "🎮 Jugando", "😴 Descansando"];
const OFFER_END = Date.parse("2027-01-02T00:00:00Z");

const PERKS = [
  { icon: ImageIcon, t: "Fondo de pantalla a tu gusto en todos tus chats" },
  { icon: Bot, t: "MAGAI como agente: cambia tu cuenta por ti" },
  { icon: CalendarClock, t: "Mensajes programados a cualquier persona" },
  { icon: Palette, t: "Colores personalizados para tus burbujas" },
  { icon: Gift, t: "Fondos navideños exclusivos" },
  { icon: Star, t: "Temas favoritos y estado de perfil" },
];

const PlusPage = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { subscribed, end, loading, refresh } = usePlus();
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [mood, setMood] = useState("");
  const [favs, setFavs] = useState<string[]>([]);
  const offer = Date.now() < OFFER_END;

  useEffect(() => {
    if (params.get("success")) { toast.success("👑 ¡Bienvenido a ChatRoom Plus!"); refresh(); }
    if (params.get("canceled")) toast("Pago cancelado");
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      setUid(data.user.id);
      const { data: p } = await supabase.from("profiles").select("wallpaper_url").eq("user_id", data.user.id).maybeSingle();
      setCurrent(p?.wallpaper_url ?? null);
      const { data: pp } = await supabase.from("plus_personalization").select("bubble_color, profile_mood, favorite_themes").eq("user_id", data.user.id).maybeSingle();
      if (pp) { setBubble(pp.bubble_color); setMood(pp.profile_mood ?? ""); setFavs(pp.favorite_themes ?? []); }
    });
  }, []);

  const pay = async () => {
    setBusy(true);
    try { await startCheckout(); } catch (e: any) { toast.error(e.message); setBusy(false); }
  };
  const manage = async () => {
    setBusy(true);
    try { await openPortal(); } catch (e: any) { toast.error(e.message); setBusy(false); }
  };

  const setWallpaper = async (value: string | null) => {
    if (!uid) return;
    const { error } = await supabase.from("profiles").update({ wallpaper_url: value }).eq("user_id", uid);
    if (error) { toast.error(error.message); return; }
    setCurrent(value); toast.success("Fondo actualizado");
  };

  const savePersonal = async (patch: { bubble_color?: string | null; profile_mood?: string; favorite_themes?: string[] }) => {
    if (!uid) return;
    const { error } = await supabase.from("plus_personalization").upsert({ user_id: uid, ...patch, updated_at: new Date().toISOString() });
    if (error) { toast.error(error.message); return false; }
    if ("bubble_color" in patch) await supabase.from("profiles").update({ bubble_color: patch.bubble_color ?? null }).eq("user_id", uid);
    return true;
  };
  const toggleFav = async (w: string) => {
    const next = favs.includes(w) ? favs.filter((x) => x !== w) : [...favs, w].slice(-12);
    if (await savePersonal({ favorite_themes: next })) setFavs(next);
  };

  const upload = async (f: File) => {
    if (!uid) return;
    const path = `wallpapers/${uid}/${Date.now()}-${f.name.replace(/[^\w.]/g, "_")}`;
    const { error } = await supabase.storage.from("social-media").upload(path, f, { upsert: true });
    if (error) { toast.error(error.message); return; }
    const { data } = supabase.storage.from("social-media").getPublicUrl(path);
    setWallpaper(`url("${data.publicUrl}") center/cover`);
  };

  return (
    <div className="min-h-[100dvh] bg-background relative overflow-x-hidden">
      <LavaParticles />
      <header className="relative z-10 px-4 py-3 flex items-center gap-3 border-b border-border glass-panel pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={() => navigate("/")} className="p-2 rounded-xl hover:bg-muted text-muted-foreground"><ArrowLeft size={18} /></button>
        <Crown size={18} className="text-primary" />
        <h1 className="font-bold">ChatRoom Plus</h1>
      </header>

      <main className="relative z-10 max-w-xl mx-auto p-4 space-y-5 pb-16">
        <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl p-6 magma-gradient text-primary-foreground shadow-2xl">
          <div className="flex items-center gap-2 text-sm opacity-90"><Crown size={16} /> Membresía</div>
          <h2 className="text-3xl font-black mt-1">ChatRoom Plus</h2>
          {offer && !subscribed ? (
            <div className="mt-1">
              <span className="inline-block text-xs font-bold px-2 py-0.5 rounded-full bg-background/25 mb-1">🎄 Oferta de Navidad · hasta el 1 de enero</span>
              <p className="text-lg font-semibold">US$0.99 <span className="text-sm opacity-80">primer mes</span> <span className="text-sm line-through opacity-70">US$1.99</span></p>
              <p className="text-xs opacity-80">Después US$1.99 / mes</p>
            </div>
          ) : (
            <p className="mt-1 text-lg font-semibold">US$1.99 <span className="text-sm opacity-80">/ mes</span></p>
          )}
          <ul className="mt-4 space-y-2">
            {PERKS.map(({ icon: I, t }) => (
              <li key={t} className="flex items-center gap-2 text-sm"><I size={16} /> {t}</li>
            ))}
          </ul>
          {loading ? (
            <div className="mt-5 flex justify-center"><Loader2 className="animate-spin" /></div>
          ) : subscribed ? (
            <div className="mt-5 space-y-2">
              <div className="flex items-center gap-2 font-semibold"><Check size={18} /> Eres Plus{end ? ` · renueva ${new Date(end).toLocaleDateString()}` : ""}</div>
              <button disabled={busy} onClick={manage} className="w-full py-3 rounded-2xl bg-background/20 font-bold">Gestionar membresía</button>
            </div>
          ) : (
            <motion.button whileTap={{ scale: 0.97 }} disabled={busy} onClick={pay}
              className="mt-5 w-full py-3.5 rounded-2xl bg-background text-foreground font-black flex items-center justify-center gap-2">
              {busy ? <Loader2 className="animate-spin" size={18} /> : <Crown size={18} />} Pagar y hacerme Plus
            </motion.button>
          )}
        </motion.section>

        <section className={`glass-panel rounded-3xl p-5 border border-border ${subscribed ? "" : "opacity-60 pointer-events-none"}`}>
          <h3 className="font-bold mb-1">Fondo de pantalla</h3>
          <p className="text-xs text-muted-foreground mb-3">{subscribed ? "Elige uno o sube tu propia foto." : "Disponible con ChatRoom Plus."}</p>
          <div className="grid grid-cols-3 gap-2">
            {WALLPAPER_PRESETS.map((w) => (
              <button key={w} onClick={() => setWallpaper(w)} style={{ background: w }}
                className={`aspect-[3/4] rounded-2xl border-2 ${current === w ? "border-primary" : "border-transparent"}`} />
            ))}
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={() => fileRef.current?.click()} className="flex-1 py-2.5 rounded-xl bg-muted text-sm font-semibold flex items-center justify-center gap-2"><Upload size={15} /> Subir foto</button>
            <button onClick={() => setWallpaper(null)} className="px-4 py-2.5 rounded-xl bg-muted text-sm">Quitar</button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </section>

        <section className={`glass-panel rounded-3xl p-5 border border-border ${subscribed ? "" : "opacity-60 pointer-events-none"}`}>
          <h3 className="font-bold mb-1">🎄 Fondos navideños exclusivos</h3>
          <p className="text-xs text-muted-foreground mb-3">Toca para usarlo · ⭐ para guardarlo en favoritos.</p>
          <div className="grid grid-cols-3 gap-2">
            {CHRISTMAS_WALLPAPERS.map((w) => (
              <div key={w} className="relative">
                <button onClick={() => setWallpaper(w)} style={{ background: w }} aria-label="Usar fondo navideño"
                  className={`w-full aspect-[3/4] rounded-2xl border-2 ${current === w ? "border-primary" : "border-transparent"}`} />
                <button onClick={() => toggleFav(w)} aria-label="Favorito" className="absolute top-1.5 right-1.5 p-1 rounded-full bg-background/60">
                  <Star size={14} className={favs.includes(w) ? "fill-primary text-primary" : "text-foreground"} />
                </button>
              </div>
            ))}
          </div>
          {favs.length > 0 && (
            <>
              <h4 className="font-semibold text-sm mt-4 mb-2">⭐ Tus favoritos</h4>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {favs.map((w) => (
                  <button key={w} onClick={() => setWallpaper(w)} style={{ background: w }} className="shrink-0 w-14 h-20 rounded-xl border border-border" />
                ))}
              </div>
            </>
          )}
        </section>

        <section className={`glass-panel rounded-3xl p-5 border border-border ${subscribed ? "" : "opacity-60 pointer-events-none"}`}>
          <h3 className="font-bold mb-1">Color de tus burbujas</h3>
          <div className="flex flex-wrap gap-2 mt-2">
            {BUBBLE_COLORS.map((c) => (
              <button key={c} aria-label={`Color ${c}`} onClick={async () => { if (await savePersonal({ bubble_color: c })) { setBubble(c); toast.success("Color guardado"); } }}
                style={{ background: c }} className={`w-9 h-9 rounded-full border-2 ${bubble === c ? "border-foreground scale-110" : "border-transparent"} transition-transform`} />
            ))}
            <label className="w-9 h-9 rounded-full border border-dashed border-border flex items-center justify-center text-xs cursor-pointer overflow-hidden relative">
              +<input type="color" className="absolute inset-0 opacity-0" onChange={async (e) => { const c = e.target.value; if (await savePersonal({ bubble_color: c })) setBubble(c); }} />
            </label>
          </div>
        </section>

        <section className={`glass-panel rounded-3xl p-5 border border-border ${subscribed ? "" : "opacity-60 pointer-events-none"}`}>
          <h3 className="font-bold mb-1">Estado de perfil</h3>
          <div className="flex flex-wrap gap-2 mt-2">
            {MOODS.map((m) => (
              <button key={m} onClick={async () => { const v = mood === m ? "" : m; if (await savePersonal({ profile_mood: v })) setMood(v); }}
                className={`px-3 py-1.5 rounded-full text-sm ${mood === m ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{m}</button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default PlusPage;

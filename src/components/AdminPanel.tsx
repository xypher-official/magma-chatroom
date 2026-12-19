import { useEffect, useState } from "react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  X, Send, Megaphone, Users, BarChart3, ShieldCheck, Ban, Trash2, Crown, MessageSquare, Sparkles, FileText, Radio, Palette,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Badges from "./Badges";
import AdminAIConsole from "./AdminAIConsole";
import CmsTab from "./CmsTab";
import EventsTab from "./EventsTab";
import { Link } from "react-router-dom";
import UiTab from "./UiTab";
import UserPickerDialog from "./UserPickerDialog";
import { Search } from "lucide-react";
import AdminAnnounceTab from "./AdminAnnounceTab";
import AdminUsersTab from "./AdminUsersTab";
import AdminControlCenter, { useAdminOverview } from "./AdminControlCenter";
import { useSearchParams } from "react-router-dom";
import { LayoutDashboard, ArrowUpRight } from "lucide-react";

interface Profile {
  user_id: string;
  username: string;
  display_name: string;
  avatar_initials: string;
  is_verified: boolean;
  is_banned: boolean;
  is_official: boolean;
}

interface AdminPanelProps {
  onClose: () => void;
  profiles: Profile[];
}

const SECTIONS = [
  { key: "home", label: "Centro de control", short: "Centro", icon: LayoutDashboard, note: "Métricas y modo del sitio" },
  { key: "ai", label: "MAGAI", short: "MAGAI", icon: Sparkles, note: "Tu asistente de administración" },
  { key: "users", label: "Usuarios", short: "Usuarios", icon: Users, note: "Verificación y moderación" },
  { key: "announce", label: "Anuncios", short: "Anuncios", icon: Megaphone, note: "Avisos globales en vivo" },
  { key: "broadcast", label: "Mensajes", short: "Mensajes", icon: MessageSquare, note: "ChatRoom Support" },
  { key: "cms", label: "Secciones del sitio", short: "Sitio", icon: FileText, note: "Contenido y páginas" },
  { key: "ui", label: "Apariencia", short: "Diseño", icon: Palette, note: "Colores y personalización" },
  { key: "events", label: "Eventos", short: "Eventos", icon: Radio, note: "Emisiones y cuenta regresiva" },
  { key: "stats", label: "Estadísticas", short: "Stats", icon: BarChart3, note: "Totales de actividad" },
];
const AdminPanel = ({ onClose, profiles }: AdminPanelProps) => {
  const [params, setParams] = useSearchParams();
  const selected = params.get("adminTab") ?? "home";
  const tab = SECTIONS.some(section => section.key === selected) ? selected : "home";
  const setTab = (key: string) => setParams(previous => { const next = new URLSearchParams(previous); next.set("adminTab", key); return next; }, { replace: true });
  const [sectionSearch, setSectionSearch] = useState("");
  const current = SECTIONS.find(section => section.key === tab)!;
  const visibleSections = SECTIONS.filter(section => `${section.label} ${section.note}`.toLowerCase().includes(sectionSearch.toLowerCase()));
  useEffect(() => { const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); if ((event.metaKey || event.ctrlKey) && event.key === "k") { event.preventDefault(); document.getElementById("admin-section-search")?.focus(); } }; document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key); }, [onClose]);
  const [broadcast, setBroadcast] = useState("");
  const [dmTarget, setDmTarget] = useState<string>("");
  const [dmTargetName, setDmTargetName] = useState<string>("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dmText, setDmText] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const realUsers = profiles.filter((p) => !p.is_official);
  const overview = useAdminOverview();
  const stats = overview.data ?? {};
  const callAction = async (body: any) => {
    const { data, error } = await supabase.functions.invoke("admin-actions", { body });
    if (error || data?.error) {
      toast.error(error?.message ?? data?.error ?? "Error");
      return null;
    }
    return data;
  };

  const handleBroadcast = async () => {
    if (!broadcast.trim()) return;
    setSending(true);
    const r = await callAction({ action: "broadcast", content: broadcast.trim() });
    setSending(false);
    if (r) {
      toast.success(`📢 Enviado a ${r.count} usuarios`);
      setBroadcast("");
      setRefreshKey((k) => k + 1);
    }
  };

  const handleDM = async () => {
    if (!dmTarget || !dmText.trim()) return;
    setSending(true);
    const r = await callAction({ action: "dm_as_support", target_user_id: dmTarget, content: dmText.trim() });
    setSending(false);
    if (r) {
      toast.success("💬 DM enviado desde ChatRoom Support");
      setDmText("");
    }
  };

  const [myUserId, setMyUserId] = useState("");
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setMyUserId(data.session?.user.id ?? "")); }, []);


  return <MotionConfig reducedMotion="user"><AnimatePresence>
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-xl sm:p-5" onClick={onClose}>
      <motion.section role="dialog" aria-modal="true" aria-label="Panel de administración" initial={{ opacity: 0, y: 25, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 28 }} onClick={event => event.stopPropagation()} className="flex h-[100dvh] w-full min-w-0 max-w-6xl flex-col overflow-hidden border border-primary/20 bg-background shadow-2xl shadow-primary/10 sm:h-[90dvh] sm:rounded-3xl" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card/80 px-4 py-3 sm:px-6 sm:py-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl magma-gradient text-primary-foreground"><Crown size={21} /></div><div className="min-w-0 flex-1"><h2 className="text-sm font-bold tracking-tight sm:text-base">MAGMA <span className="font-normal text-muted-foreground">/ Admin</span></h2><p className="text-[10px] text-muted-foreground">Centro de operaciones de ChatRoom</p></div><span className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-medium text-primary sm:flex"><ShieldCheck size={12} /> Acceso protegido</span><button aria-label="Cerrar panel de administración" onClick={onClose} className="rounded-xl p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"><X size={20} /></button></header>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="shrink-0 border-b border-border bg-card/30 md:w-56 md:border-b-0 md:border-r"><div className="px-3 pt-3"><label className="relative block"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input id="admin-section-search" aria-label="Buscar sección" placeholder="Buscar sección…" value={sectionSearch} onChange={event => setSectionSearch(event.target.value)} className="w-full rounded-xl border border-border bg-background/70 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-primary/50" /></label></div><nav aria-label="Secciones de administración" className="flex gap-1 overflow-x-auto px-3 py-3 scrollbar-magma md:flex-col md:overflow-x-hidden">{visibleSections.map(({ key, label, short, icon: Icon }) => <button key={key} aria-label={label} aria-current={tab === key ? 'page' : undefined} onClick={() => { setTab(key); setSectionSearch(""); }} className={`relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium transition ${tab === key ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`}><Icon size={16} /><span className="md:hidden">{short}</span><span className="hidden md:inline">{label}</span>{tab === key && <motion.span layoutId="admin-active" className="absolute inset-0 rounded-xl border border-primary/25" />}</button>)}{!visibleSections.length && <p className="px-2 py-3 text-xs text-muted-foreground">Sin resultados</p>}</nav><div className="hidden border-t border-border px-5 py-5 md:block"><p className="text-[10px] uppercase tracking-widest text-muted-foreground">Powered by Magma</p><p className="mt-2 text-xs text-primary">Más cerca, en comunidad.</p></div></aside>
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain scrollbar-magma"><div className="flex items-center gap-3 border-b border-border/60 px-4 py-4 sm:px-6"><current.icon size={18} className="text-primary" /><div><h3 className="text-sm font-semibold">{current.label}</h3><p className="mt-0.5 text-[11px] text-muted-foreground">{current.note}</p></div></div><AnimatePresence mode="wait"><motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .18 }} className="min-w-0 p-4 sm:p-6">
            {tab === "home" && <AdminControlCenter onNavigate={setTab} />}
            {tab === "ai" && <AdminAIConsole />}
            {tab === "announce" && <AdminAnnounceTab myUserId={myUserId} />}
            {tab === "cms" && <CmsTab />}
            {tab === "ui" && <UiTab />}
            {tab === "events" && <><EventsTab /><Link to="/studio/events" className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary/10 p-3 text-sm font-semibold text-primary">Abrir Event Studio <ArrowUpRight size={16} /></Link></>}
            {tab === "broadcast" && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                    <Megaphone size={16} className="text-primary" /> Broadcast a TODOS
                  </h3>
                  <p className="text-xs text-muted-foreground mb-3">
                    Aparecerá en cada usuario como mensaje de <strong className="text-sky-400">ChatRoom Support</strong>.
                  </p>
                  <textarea
                    value={broadcast}
                    onChange={(e) => setBroadcast(e.target.value)}
                    rows={3}
                    placeholder="Escribe el anuncio para todos los usuarios..."
                    className="w-full px-4 py-3 rounded-xl bg-input border border-border text-foreground text-sm outline-none focus:ring-2 focus:ring-ring/50 resize-none"
                  />
                  <motion.button
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    onClick={handleBroadcast} disabled={sending || !broadcast.trim()}
                    className="mt-3 w-full py-3 rounded-xl magma-gradient text-primary-foreground font-semibold magma-glow-sm disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Send size={16} /> Enviar a {stats.users ?? realUsers.length} usuarios
                  </motion.button>
                </section>

                <div className="border-t border-border pt-6">
                  <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                    <MessageSquare size={16} className="text-primary" /> Mensaje directo (DM)
                  </h3>
                  <p className="text-xs text-muted-foreground mb-3">
                    Solo lo recibe el usuario seleccionado, también desde ChatRoom Support.
                  </p>
                  <button onClick={() => setPickerOpen(true)}
                    className="w-full mb-2 px-4 py-3 rounded-xl bg-input border border-border text-foreground text-sm outline-none focus:ring-2 focus:ring-ring/50 flex items-center gap-2 hover:border-primary/40 transition-colors">
                    <Search size={14} className="text-muted-foreground" />
                    <span className={dmTargetName ? "text-foreground" : "text-muted-foreground"}>
                      {dmTargetName || "Buscar usuario… (filtros, alfabético, recientes, importantes)"}
                    </span>
                  </button>
                  <textarea
                    value={dmText}
                    onChange={(e) => setDmText(e.target.value)}
                    rows={2}
                    placeholder="Mensaje privado..."
                    className="w-full px-4 py-3 rounded-xl bg-input border border-border text-foreground text-sm outline-none focus:ring-2 focus:ring-ring/50 resize-none"
                  />
                  <motion.button
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    onClick={handleDM} disabled={sending || !dmTarget || !dmText.trim()}
                    className="mt-3 w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Send size={16} /> Enviar DM
                  </motion.button>
                </div>
              </div>
            )}


            {tab === "users" && <AdminUsersTab profiles={profiles} myUserId={myUserId} onMessage={(id, name) => { setDmTarget(id); setDmTargetName(name); setTab("broadcast"); }} />}
            {tab === "stats" && <div className="grid grid-cols-2 gap-3">{[["Usuarios", stats.users], ["Mensajes", stats.msgs], ["Conversaciones", stats.convs], ["Mensajes globales", stats.bcasts], ["Bloqueados", stats.banned], ["Videos", stats.videos]].map(([label, value]) => <div key={label} className="rounded-2xl border border-border bg-card/60 p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-bold text-primary">{value ?? '—'}</p></div>)}</div>}
          </motion.div></AnimatePresence></main>
        </div>
      </motion.section>
    </motion.div>
    <UserPickerDialog open={pickerOpen} myUserId={myUserId} onClose={() => setPickerOpen(false)} onPick={(id, name) => { setDmTarget(id); setDmTargetName(name); setPickerOpen(false); }} />
  </AnimatePresence></MotionConfig>;
};
export default AdminPanel;

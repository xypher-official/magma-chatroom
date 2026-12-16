import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Ban, Check, MessageSquare, Search, ShieldCheck, Trash2, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Badges from "./Badges";

export interface AdminProfile {
  user_id: string;
  username: string;
  display_name: string;
  avatar_initials: string;
  avatar_url?: string | null;
  is_verified: boolean;
  is_banned: boolean;
  is_official: boolean;
}

type Filter = "all" | "verified" | "banned";

interface Props {
  profiles: AdminProfile[];
  myUserId: string;
  onMessage: (userId: string, name: string) => void;
}

const AdminUsersTab = ({ profiles, myUserId, onMessage }: Props) => {
  const [rows, setRows] = useState(profiles.filter((profile) => !profile.is_official));
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    setRows(profiles.filter((profile) => !profile.is_official));
  }, [profiles]);

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return rows
      .filter((profile) => filter === "all" || (filter === "verified" ? profile.is_verified : profile.is_banned))
      .filter((profile) => !normalized || `${profile.display_name} ${profile.username}`.toLowerCase().includes(normalized))
      .sort((a, b) => a.display_name.localeCompare(b.display_name));
  }, [rows, query, filter]);

  const run = async (profile: AdminProfile, action: string, value?: boolean) => {
    setPending(profile.user_id);
    const { data, error } = await supabase.functions.invoke("admin-actions", {
      body: { action, target_user_id: profile.user_id, value },
    });
    setPending(null);
    if (error || data?.error) {
      toast.error(data?.error ?? error?.message ?? "No se pudo completar la acción");
      return false;
    }
    return true;
  };

  const toggleVerified = async (profile: AdminProfile) => {
    if (!(await run(profile, "set_verified", !profile.is_verified))) return;
    setRows((current) => current.map((row) => row.user_id === profile.user_id ? { ...row, is_verified: !row.is_verified } : row));
    toast.success(profile.is_verified ? `Verificación retirada a ${profile.display_name}` : `${profile.display_name} ahora está verificado`);
  };

  const toggleBanned = async (profile: AdminProfile) => {
    if (!(await run(profile, "set_banned", !profile.is_banned))) return;
    setRows((current) => current.map((row) => row.user_id === profile.user_id ? { ...row, is_banned: !row.is_banned } : row));
    toast.success(profile.is_banned ? `${profile.display_name} fue desbloqueado` : `${profile.display_name} fue bloqueado`);
  };

  const remove = async (profile: AdminProfile) => {
    if (!window.confirm(`¿Eliminar permanentemente a ${profile.display_name}? Esta acción no se puede deshacer.`)) return;
    if (!(await run(profile, "delete_user"))) return;
    setRows((current) => current.filter((row) => row.user_id !== profile.user_id));
    toast.success(`${profile.display_name} fue eliminado`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar usuarios</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nombre o @usuario…"
            className="w-full rounded-xl border border-border bg-input py-2.5 pl-10 pr-9 text-sm text-foreground outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
          />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Limpiar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground">
              <X size={14} />
            </button>
          )}
        </label>
        <div className="flex rounded-xl border border-border bg-muted/30 p-1" aria-label="Filtrar usuarios">
          {([ ["all", "Todos"], ["verified", "Verificados"], ["banned", "Bloqueados"] ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`relative flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition sm:flex-none ${filter === key ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
        <span>{visible.length} de {rows.length} usuarios</span>
        <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Gestión protegida</span>
      </div>

      <motion.div layout className="space-y-2">
        <AnimatePresence initial={false} mode="popLayout">
          {visible.map((profile, index) => {
            const busy = pending === profile.user_id;
            const isMe = profile.user_id === myUserId;
            return (
              <motion.article
                layout
                key={profile.user_id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: busy ? 0.55 : 1, y: 0 }}
                exit={{ opacity: 0, x: -30, scale: 0.98 }}
                transition={{ delay: Math.min(index * 0.025, 0.2) }}
                className={`group rounded-2xl border p-3 transition-colors sm:p-4 ${profile.is_banned ? "border-destructive/30 bg-destructive/5" : "border-border bg-card/50 hover:border-primary/25 hover:bg-primary/[0.03]"}`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-primary/15 text-sm font-bold text-primary ring-1 ring-primary/20">
                      {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : profile.avatar_initials || <UserRound size={18} />}
                    </div>
                    {profile.is_verified && <span className="absolute -bottom-1 -right-1 rounded-full bg-card p-0.5 text-primary"><ShieldCheck size={13} /></span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-sm font-semibold text-foreground">{profile.display_name}</h3>
                      <Badges isVerified={profile.is_verified} size={12} />
                      {isMe && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">Tú</span>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">@{profile.username}</p>
                  </div>
                  <span className={`hidden rounded-full px-2.5 py-1 text-[10px] font-semibold sm:inline-flex ${profile.is_banned ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
                    {profile.is_banned ? "Bloqueado" : "Activo"}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3 sm:flex sm:justify-end">
                  <button onClick={() => onMessage(profile.user_id, profile.display_name)} disabled={busy} className="flex items-center justify-center gap-1.5 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:opacity-50">
                    <MessageSquare size={14} /> Mensaje
                  </button>
                  <button onClick={() => toggleVerified(profile)} disabled={busy} className="flex items-center justify-center gap-1.5 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:opacity-50">
                    {profile.is_verified ? <X size={14} /> : <Check size={14} />} {profile.is_verified ? "Quitar verificación" : "Verificar"}
                  </button>
                  {!isMe && (
                    <>
                      <button onClick={() => toggleBanned(profile)} disabled={busy} className="flex items-center justify-center gap-1.5 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50">
                        <Ban size={14} /> {profile.is_banned ? "Desbloquear" : "Bloquear"}
                      </button>
                      <button onClick={() => remove(profile)} disabled={busy} aria-label={`Eliminar a ${profile.display_name}`} className="flex items-center justify-center gap-1.5 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive transition hover:bg-destructive/20 disabled:opacity-50">
                        <Trash2 size={14} /> Eliminar
                      </button>
                    </>
                  )}
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
      </motion.div>

      {!visible.length && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-dashed border-border py-12 text-center">
          <Search className="mx-auto mb-3 text-muted-foreground" size={24} />
          <p className="text-sm font-medium text-foreground">No encontramos usuarios</p>
          <p className="mt-1 text-xs text-muted-foreground">Prueba otro nombre o cambia el filtro.</p>
        </motion.div>
      )}
    </div>
  );
};

export default AdminUsersTab;

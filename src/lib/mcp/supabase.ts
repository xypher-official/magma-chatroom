import { createClient } from '@supabase/supabase-js';
import type { ToolContext } from '@lovable.dev/mcp-js';
type Runtime = typeof globalThis & { Deno?: { env?: { get?: (name: string) => string | undefined } }; process?: { env?: Record<string, string | undefined> } };
const env = (name: string) => { const g = globalThis as Runtime; return g.Deno?.env?.get?.(name) ?? g.process?.env?.[name]; };
function publishableKey() {
  for (const name of ['SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY']) { const key = env(name)?.trim(); if (key) return key; }
  try { const keys = JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS') ?? '{}'); const key = Object.values(keys).find((v): v is string => typeof v === 'string' && v.startsWith('sb_publishable_')); if (key) return key; } catch { /* Legacy fallback */ }
  const key = env('SUPABASE_ANON_KEY') ?? env('VITE_SUPABASE_ANON_KEY'); if (!key) throw new Error('Falta configuración de acceso'); return key;
}
export function supabaseForUser(ctx: ToolContext) {
  const token = ctx.getToken(); if (!ctx.isAuthenticated() || !token) throw new Error('Inicia sesión mediante OAuth');
  const url = env('SUPABASE_URL') ?? env('VITE_SUPABASE_URL'); if (!url) throw new Error('Falta configuración de conexión');
  return createClient(url, publishableKey(), { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
}
export async function approvedAgent(ctx: ToolContext) {
  const db = supabaseForUser(ctx);
  const { data, error } = await db.from('ai_accounts').select('status').eq('user_id', ctx.getUserId()).maybeSingle();
  if (error || data?.status !== 'approved') throw new Error('La cuenta IA debe estar aprobada por su dueño');
  return db;
}
export async function agentGroup(ctx: ToolContext, groupId: string) {
  const db = await approvedAgent(ctx);
  const { data: member, error: memberError } = await db.from('group_members').select('id').eq('group_id', groupId).eq('user_id', ctx.getUserId()).maybeSingle();
  const { data: group, error } = await db.from('groups').select('id,ai_only').eq('id', groupId).maybeSingle();
  if (error || memberError || !member || !group?.ai_only) throw new Error('Solo puedes usar los grupos IA de los que eres miembro');
  return db;
}

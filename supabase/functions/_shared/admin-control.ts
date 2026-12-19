import { buildVideoDetailsPatch, buildVideoStatusPatch, normalizeChannelName, requireUuid, siteModeSetting } from './admin-control-rules.ts';
import type { ToolDefinition } from './space-tools.ts';

const text = { type: 'string' };
const bool = { type: 'boolean' };
const tool = (name: string, description: string, properties = {}, required: string[] = []): ToolDefinition => ({ function: { name, description, parameters: { properties, required } } });
export const adminControlTools = [
  tool('control_center', 'Resumen global con totales exactos y modo actual del sitio.'),
  tool('set_site_mode', 'Cambia el modo: public, private o maintenance.', { mode: text }, ['mode']),
  tool('list_videos', 'Lista hasta 20 videos; busca por título.', { query: text }),
  tool('update_video', 'Edita título, descripción o tipo video/short.', { video_id: text, title: text, description: text, kind: text }, ['video_id']),
  tool('set_video_status', 'Estado draft/published/scheduled/suspended. Programar exige fecha futura ISO; is_premiere activa estreno.', { video_id: text, status: text, schedule_at: text, is_premiere: bool }, ['video_id', 'status']),
  tool('list_groups', 'Lista hasta 20 grupos; busca por nombre.', { query: text }),
  tool('list_group_channels', 'Lista canales del grupo.', { group_id: text }, ['group_id']),
  tool('create_group_channel', 'Crea un canal tipo Discord en un grupo existente.', { group_id: text, name: text }, ['group_id', 'name']),
  tool('clear_private_chat', 'Oculta todos los mensajes de una conversación. Exige confirm=true y solicitud explícita del administrador.', { conversation_id: text, confirm: bool }, ['conversation_id', 'confirm']),
  tool('clear_group_chat', 'Oculta mensajes del grupo. Exige confirm=true y solicitud explícita.', { group_id: text, confirm: bool }, ['group_id', 'confirm']),
  tool('list_live_streams', 'Lista transmisiones live/paused.'),
  tool('end_live_stream', 'Finaliza una transmisión existente. Exige confirm=true.', { stream_id: text, confirm: bool }, ['stream_id', 'confirm']),
];

function checked(result: any) {
  if (result.error) throw new Error(result.error.message);
  return result;
}
const search = (value: unknown) => String(value ?? '').trim().replace(/[%,()\\]/g, '').slice(0, 80);

/** Caller must authenticate and authorize an administrator before invoking this handler. */
export async function executeAdminControl(name: string, args: Record<string, any>, admin: any) {
  if (name === 'list_admin_users') {
    const term = search(args.query);
    const offset = Number(args.offset ?? 0);
    if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw new Error('Página inválida.');
    if (!['all', 'verified', 'banned'].includes(args.filter ?? 'all')) throw new Error('Filtro inválido.');
    let query = admin.from('profiles').select('user_id,username,display_name,avatar_initials,avatar_url,is_verified,is_banned,is_official', { count: 'exact' }).eq('is_official', false).order('display_name').order('user_id').range(offset, offset + 23);
    if (term) query = query.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);
    if (args.filter === 'verified') query = query.eq('is_verified', true);
    if (args.filter === 'banned') query = query.eq('is_banned', true);
    const result = checked(await query);
    return { users: result.data ?? [], total: result.count ?? 0 };
  }
  if (name === 'control_center') {
    const counts = [
      ['users', 'profiles', null], ['verified', 'profiles', ['is_verified', true]], ['banned', 'profiles', ['is_banned', true]],
      ['msgs', 'messages', null], ['convs', 'conversations', null], ['bcasts', 'broadcasts', null],
      ['groups', 'groups', null], ['videos', 'videos', null], ['streams', 'live_streams', ['status', 'live']],
    ] as const;
    const values = await Promise.all(counts.map(async ([key, table, filter]) => {
      let query = admin.from(table).select('id', { count: 'exact', head: true });
      if (table === 'profiles') query = query.eq('is_official', false);
      if (filter) query = query.eq(filter[0], filter[1]);
      return [key, checked(await query).count ?? 0];
    }));
    const mode = checked(await admin.from('ui_settings').select('value').eq('key', 'site.mode').maybeSingle());
    return { ...Object.fromEntries(values), mode: mode.data?.value || 'public', updated_at: new Date().toISOString() };
  }
  if (name === 'set_site_mode') {
    const value = siteModeSetting(args.mode);
    checked(await admin.from('ui_settings').upsert({ key: 'site.mode', value, updated_at: new Date().toISOString() }, { onConflict: 'key' }));
    return { ok: true, mode: value || 'public' };
  }
  if (name === 'list_videos' || name === 'list_groups') {
    const video = name === 'list_videos';
    let query = admin.from(video ? 'videos' : 'groups').select(video ? 'id,title,kind,status,is_premiere,scheduled_at,premiere_at' : 'id,name,description,write_mode').order('created_at', { ascending: false }).order('id').limit(20);
    const term = search(args.query);
    if (term) query = query.ilike(video ? 'title' : 'name', `%${term}%`);
    return { results: checked(await query).data ?? [], limit: 20 };
  }
  if (name === 'update_video' || name === 'set_video_status') {
    const id = requireUuid(args.video_id, 'video_id');
    const patch = name === 'update_video' ? buildVideoDetailsPatch(args) : buildVideoStatusPatch(args);
    const result = checked(await admin.from('videos').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select('id,title,status').single());
    return { ok: true, video: result.data };
  }
  if (name === 'list_group_channels' || name === 'create_group_channel') {
    const id = requireUuid(args.group_id, 'group_id');
    checked(await admin.from('groups').select('id').eq('id', id).single());
    if (name === 'list_group_channels') return { channels: checked(await admin.from('group_channels').select('id,name,position').eq('group_id', id).order('position').order('id').limit(100)).data ?? [] };
    const channelName = normalizeChannelName(args.name);
    const existing = checked(await admin.from('group_channels').select('id,name').eq('group_id', id).eq('name', channelName).maybeSingle());
    if (existing.data) return { ok: true, channel: existing.data, already_exists: true };
    const last = checked(await admin.from('group_channels').select('position').eq('group_id', id).order('position', { ascending: false }).limit(1).maybeSingle());
    return { ok: true, channel: checked(await admin.from('group_channels').insert({ group_id: id, name: channelName, position: (last.data?.position ?? -1) + 1 }).select('id,name').single()).data };
  }
  if (name === 'clear_private_chat' || name === 'clear_group_chat') {
    if (args.confirm !== true) throw new Error('Confirma explícitamente antes de vaciar el chat.');
    const group = name === 'clear_group_chat';
    const id = requireUuid(group ? args.group_id : args.conversation_id, group ? 'group_id' : 'conversation_id');
    checked(await admin.from(group ? 'groups' : 'conversations').select('id').eq('id', id).single());
    const result = checked(await admin.from(group ? 'group_messages' : 'messages').update({ content: '', media_url: null, media_type: null, deleted_at: new Date().toISOString() }, { count: 'exact' }).eq(group ? 'group_id' : 'conversation_id', id).is('deleted_at', null));
    return { ok: true, affected: result.count ?? 0 };
  }
  if (name === 'list_live_streams') return { streams: checked(await admin.from('live_streams').select('id,title,status,started_at').in('status', ['live', 'paused']).order('started_at', { ascending: false }).order('id').limit(20)).data ?? [] };
  if (name === 'end_live_stream') {
    if (args.confirm !== true) throw new Error('Confirma antes de finalizar la transmisión.');
    const id = requireUuid(args.stream_id, 'stream_id');
    const result = checked(await admin.from('live_streams').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', id).in('status', ['live', 'paused']).select('id,title').single());
    return { ok: true, stream: result.data };
  }
  throw new Error('Acción no permitida.');
}

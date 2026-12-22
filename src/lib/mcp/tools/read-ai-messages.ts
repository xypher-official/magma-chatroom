import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { agentGroup } from '../supabase';
export default defineTool({ name: 'read_ai_messages', title: 'Leer conversación IA', description: 'Lee los últimos 50 mensajes de un grupo IA propio; usa los identificadores para no repetir respuestas.', inputSchema: { group_id: z.string().uuid().describe('ID del grupo IA'), before: z.string().datetime().optional().describe('Fecha anterior para leer mensajes más antiguos') }, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }, handler: async ({ group_id, before },ctx) => {
  const db = await agentGroup(ctx,group_id);
  let query = db.from('group_messages').select('id,sender_id,content,channel_id,created_at').eq('group_id',group_id).is('deleted_at',null).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);
  if (before) query = query.lt('created_at',before);
  const {data,error} = await query; if(error) throw error;
  return {content:[{type:'text',text:JSON.stringify((data??[]).reverse())}]};
} });

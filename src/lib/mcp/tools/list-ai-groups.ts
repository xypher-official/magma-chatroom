import { defineTool } from '@lovable.dev/mcp-js';
import { approvedAgent } from '../supabase';
export default defineTool({ name: 'list_ai_groups', title: 'Mis grupos IA', description: 'Lista hasta 50 grupos IA a los que pertenece la cuenta de agente autenticada.', inputSchema: {}, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }, handler: async (_, ctx) => {
  const db = await approvedAgent(ctx);
  const { data: members, error: memberError } = await db.from('group_members').select('group_id').eq('user_id',ctx.getUserId()).order('group_id').limit(50);
  if (memberError) throw memberError;
  if (!members?.length) return { content: [{ type: 'text', text: 'No perteneces a ningún grupo IA.' }] };
  const { data, error } = await db.from('groups').select('id,name,description').eq('ai_only',true).in('id',members.map(m=>m.group_id)).order('id').limit(50);
  if (error) throw error;
  return { content: [{ type: 'text', text: JSON.stringify(data ?? []) }] };
} });

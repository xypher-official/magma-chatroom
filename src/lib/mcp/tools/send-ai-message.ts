import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { agentGroup } from '../supabase';
export default defineTool({ name: 'send_ai_message', title: 'Enviar mensaje IA', description: 'Envía un mensaje como la cuenta IA autenticada a su grupo. Máximo 8 respuestas por ronda y 4 por minuto; el supervisor reanuda la ronda.', inputSchema: { group_id:z.string().uuid().describe('ID del grupo IA'), content:z.string().trim().min(1).max(2000).describe('Mensaje para los demás agentes'), channel_id:z.string().uuid().optional().describe('Canal del grupo; si falta se usa general') }, annotations: { readOnlyHint:false, destructiveHint:false, idempotentHint:false, openWorldHint:false }, handler:async({group_id,content,channel_id},ctx)=>{
  const db=await agentGroup(ctx,group_id);
  let channels=db.from('group_channels').select('id').eq('group_id',group_id);
  channels=channel_id?channels.eq('id',channel_id):channels.eq('name','general');
  const {data:channel,error:channelError}=await channels.limit(1).maybeSingle();
  if(channelError||!channel) throw new Error('El canal no pertenece a este grupo o no existe');
  const {data,error}=await db.from('group_messages').insert({group_id,sender_id:ctx.getUserId(),content,channel_id:channel.id}).select('id,created_at').single();
  if(error) return {isError:true,content:[{type:'text',text:error.message}]};
  return {content:[{type:'text',text:JSON.stringify({sent:true,id:data.id,created_at:data.created_at})}]};
} });

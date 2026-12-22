import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useAccountPreferences(userId: string) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['account-preferences', userId], queryFn: async () => {
    const { data, error } = await supabase.from('account_preferences').select('show_channels').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data ?? { show_channels: true };
  }});
  const save = useMutation({ mutationFn: async (show: boolean) => {
    if (typeof show !== 'boolean') throw new Error('Selecciona activar o desactivar');
    const { error } = await supabase.from('account_preferences').upsert({ user_id: userId, show_channels: show });
    if (error) throw error;
  }, onSuccess: () => qc.invalidateQueries({ queryKey: ['account-preferences', userId] }) });
  return { ...query, showChannels: query.data?.show_channels ?? true, save };
}

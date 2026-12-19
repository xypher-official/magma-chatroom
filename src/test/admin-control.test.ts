import { describe, it, expect, vi } from 'vitest';
import { executeAdminControl, adminControlTools } from '../../supabase/functions/_shared/admin-control';
import { parseSpaceToolCalls } from '../../supabase/functions/_shared/space-tools';

function client(responses: any[]) {
  const chains: any[] = [];
  const admin = { from: vi.fn(() => {
    const response = responses.shift();
    const chain: any = {};
    for (const method of ['select', 'eq', 'is', 'in', 'order', 'limit', 'maybeSingle', 'single', 'update', 'upsert', 'insert', 'range', 'or', 'ilike']) chain[method] = vi.fn(() => chain);
    chain.then = (ok: any) => Promise.resolve(response).then(ok);
    chains.push(chain);
    return chain;
  }) };
  return { admin, chains };
}
describe('admin control actions', () => {
  it('uses exact counts rather than estimating from a capped list', async () => {
    const { admin } = client([...Array.from({ length: 9 }, (_, i) => ({ count: 1200 + i })), { data: { value: 'maintenance' } }]);
    const result = await executeAdminControl('control_center', {}, admin);
    expect(result.users).toBe(1200);
    expect(result.mode).toBe('maintenance');
    expect(admin.from).toHaveBeenCalledTimes(10);
  });
  it('never reports success after a failed mode write', async () => {
    const { admin } = client([{ error: { message: 'write denied' } }]);
    await expect(executeAdminControl('set_site_mode', { mode: 'private' }, admin)).rejects.toThrow('write denied');
  });
  it('does not touch a chat without confirmation', async () => {
    const { admin } = client([]);
    await expect(executeAdminControl('clear_group_chat', { group_id: '123e4567-e89b-42d3-a456-426614174000', confirm: false }, admin)).rejects.toThrow();
    expect(admin.from).not.toHaveBeenCalled();
  });
  it('only clears the chosen chat and preserves already deleted messages', async () => {
    const { admin, chains } = client([{ data: { id: '123e4567-e89b-42d3-a456-426614174000' } }, { count: 5 }]);
    const result = await executeAdminControl('clear_group_chat', { group_id: '123e4567-e89b-42d3-a456-426614174000', confirm: true }, admin);
    expect(result.affected).toBe(5);
    expect(chains[1].eq).toHaveBeenCalledWith('group_id', '123e4567-e89b-42d3-a456-426614174000');
    expect(chains[1].is).toHaveBeenCalledWith('deleted_at', null);
  });
  it('never reports a missing video as successfully updated', async () => {
    const { admin } = client([{ error: { message: 'missing video' } }]);
    await expect(executeAdminControl('update_video', { video_id: '123e4567-e89b-42d3-a456-426614174000', title: 'Nuevo título' }, admin)).rejects.toThrow('missing video');
  });
  it('validates proposed calls against the expanded allowlist', () => {
    expect(parseSpaceToolCalls('```magma-tool\n{"name":"set_site_mode","args":{"mode":"private"}}\n```', adminControlTools)).toEqual([{ name: 'set_site_mode', args: { mode: 'private' } }]);
    expect(() => parseSpaceToolCalls('```magma-tool\n{"name":"execute_sql","args":{"sql":"delete"}}\n```', adminControlTools)).toThrow();
    expect(() => parseSpaceToolCalls('```magma-tool\n{"name":"end_live_stream","args":{"stream_id":"x","confirm":"true"}}\n```', adminControlTools)).toThrow();
  });
});

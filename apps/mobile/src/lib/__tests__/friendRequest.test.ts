import { requestFriend } from '../friendsApi';

const mockInsert = jest.fn();
const mockRpc = jest.fn();
jest.mock('../supabase', () => {
  const client = { from: () => ({ insert: (row: unknown) => mockInsert(row) }), rpc: (name: string, args: unknown) => mockRpc(name, args) };
  return { supabase: client, requireSupabase: () => client };
});

const duplicate = { error: { code: '23505', message: 'duplicate key value violates unique constraint "friendships_pkey"' } };

describe('requestFriend', () => {
  beforeEach(() => {
    mockInsert.mockReset();
    mockRpc.mockReset();
  });

  it('sends a new request', async () => {
    mockInsert.mockResolvedValue({ error: null });
    await expect(requestFriend('me', 'ash')).resolves.toBe(true);
    expect(mockInsert).toHaveBeenCalledWith({ requester_id: 'me', addressee_id: 'ash' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('treats a double tap as already asked', async () => {
    mockInsert.mockResolvedValue(duplicate);
    mockRpc.mockResolvedValue({ error: { code: 'P0002', message: 'No friend request from them' } });
    await expect(requestFriend('me', 'ash')).resolves.toBe(false);
  });

  it('accepts their request if they asked first', async () => {
    mockInsert.mockResolvedValue(duplicate);
    mockRpc.mockResolvedValue({ error: null });
    await expect(requestFriend('me', 'ash')).resolves.toBe(false);
    expect(mockRpc).toHaveBeenCalledWith('accept_friend', { p_from: 'ash' });
  });

  it('still reports other errors', async () => {
    mockInsert.mockResolvedValue({ error: { code: '42501', message: 'not allowed' } });
    await expect(requestFriend('me', 'ash')).rejects.toMatchObject({ code: '42501' });
  });
});

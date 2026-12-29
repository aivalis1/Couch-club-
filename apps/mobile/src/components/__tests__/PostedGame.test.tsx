import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'test-renderer';

import type { PostGame } from '@/lib/friendsApi';
import { nextCheck, withScore } from '@/lib/gameScores';

import { SportsMedia } from '../PostCard';

jest.mock('@expo/vector-icons/Ionicons', () => 'Icon');
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
let mockScores: object[] | Error = [];
const mockInvoke = jest.fn(async (_name: string, _o: { body: any }) => (mockScores instanceof Error ? { data: null, error: mockScores } : { data: { scores: mockScores }, error: null }));
jest.mock('@/lib/supabase', () => {
  const client = { functions: { invoke: (name: string, o: { body: any }) => mockInvoke(name, o) } };
  return { supabase: client, requireSupabase: () => client };
});

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const game = (id: string, extra: Partial<PostGame> = {}): PostGame => ({
  externalId: id, leagueId: 'nfl', homeTeamName: 'Lions', awayTeamName: 'Giants', startsAt: ago(2), status: 'live', homeScore: 14, awayScore: 7, ...extra,
});

type Node = { props: Record<string, any>; children: (Node | string)[] };
const words = (n: Node): string => n.children.map((c) => (typeof c === 'string' ? c : `${words(c)} `)).join('');

async function draw(games: PostGame[]) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 1 } } });
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => {
    root.render(<QueryClientProvider client={client}>{games.map((g) => <SportsMedia key={g.externalId} game={g} watching />)}</QueryClientProvider>);
  });
  await act(async () => void (await new Promise((done) => setTimeout(done, 150))));
  const text = words(root.container as unknown as Node);
  await act(async () => root.unmount());
  client.clear();
  return text;
}

describe('the score on a posted game', () => {
  beforeEach(() => mockInvoke.mockClear());

  it('moves on from what it was when posted, with one request for every post', async () => {
    mockScores = [
      { id: 'espn:1', status: 'live', homeScore: 14, awayScore: 10, clock: '8:05 - 4th' },
      { id: 'espn:2', status: 'final', homeScore: 21, awayScore: 17 },
    ];
    const text = await draw([game('espn:1'), game('espn:2')]);
    expect(text).toContain('14 - 10');
    expect(text).toContain('LIVE · 8:05 - 4th');
    expect(text).toContain('21 - 17');
    expect(text).toContain('Full time');
    expect(text).not.toContain('14 - 7');
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it('keeps the posted score when the server cannot answer', async () => {
    mockScores = new Error('offline');
    expect(await draw([game('espn:1')])).toContain('14 - 7');
  });

  it('does not ask about games that are over, or have not started', async () => {
    const text = await draw([game('espn:1', { status: 'final' }), game('espn:2', { status: 'scheduled', startsAt: ago(-3), homeScore: undefined, awayScore: undefined })]);
    expect(text).toContain('14 - 7');
    expect(mockInvoke).not.toHaveBeenCalled();
  });
});

describe('when to check again', () => {
  const now = Date.now();
  it('waits for kick-off, then every minute, and stops once it is over', () => {
    expect(nextCheck(game('1', { startsAt: ago(-0.5) }), null, now)).toBeGreaterThan(29 * 60 * 1000);
    expect(nextCheck(game('1'), { id: '1', status: 'live' }, now)).toBe(60 * 1000);
    expect(nextCheck(game('1'), { id: '1', status: 'final', homeScore: 1, awayScore: 0 }, now)).toBe(false);
    expect(nextCheck(game('1', { startsAt: ago(30) }), null, now)).toBe(false);
  });
  it('an old post nobody can look up stops saying LIVE', () => {
    expect(withScore(game('1', { startsAt: ago(30) }), null, now)).toMatchObject({ status: 'scheduled', homeScore: undefined });
  });
});

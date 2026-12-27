import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, useEffect } from 'react';
import { createRoot } from 'test-renderer';

import type { Post } from '@/lib/friendsApi';
import { useMyQueue } from '@/lib/watchApi';

import { PostCard } from '../PostCard';

const mockOpenTitle = jest.fn();
jest.mock('@/lib/openTitle', () => ({ openTitle: (...a: unknown[]) => mockOpenTitle(...a) }));
jest.mock('@expo/vector-icons/Ionicons', () => 'Icon');
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

// One person's row for one show, kept the way the database keeps it.
let mockEntry: { saved: boolean; favorite: boolean; status: string | null };
let mockFail = false;
jest.mock('@/lib/supabase', () => {
  const library = () => {
    let change: object | undefined;
    let write = false;
    let only: (string | null)[] | undefined;
    const run = () => {
      if (write && mockFail) return { data: null, error: new Error('offline') };
      if (write && (!only || only.includes(mockEntry.status))) {
        const { saved, favorite, status } = { ...mockEntry, ...change };
        mockEntry = { saved, favorite, status };
      }
      const titles = { id: 't1', kind: 'show', name: 'Severance', year: 2022, poster_path: null, external_ids: [{ provider: 'tmdb', external_id: '95396' }] };
      return { data: write ? null : [{ title_id: 't1', updated_at: '', ...mockEntry, titles }], error: null };
    };
    const query: any = {
      select: () => query,
      eq: () => query,
      order: () => query,
      in: (_column: string, values: string[]) => ((only = values), query),
      upsert: (row: object) => ((write = true), (change = row), query),
      update: (row: object) => ((write = true), (change = row), query),
      then: (done: (r: unknown) => unknown, failed: (e: unknown) => unknown) => Promise.resolve().then(run).then(done, failed),
    };
    return query;
  };
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
    functions: { invoke: async () => ({ data: { titleId: 't1' }, error: null }) },
    from: library,
  };
  return { supabase: client, requireSupabase: () => client };
});

const post = {
  id: 'p1',
  author: { id: 'u2', name: 'Alex', username: null, avatarUrl: null },
  mine: false,
  watching: true,
  recommend: false,
  topic: 'shows',
  title: { kind: 'show', externalId: '95396', name: 'Severance' },
  createdAt: new Date().toISOString(),
  isPublic: false,
  likes: 0,
  comments: 0,
  likedByMe: false,
} as unknown as Post;

let watchlist: string[] = [];
function Watchlist() {
  const { watchNext } = useMyQueue();
  useEffect(() => {
    watchlist = watchNext.map((t) => t.name);
  });
  return null;
}

type Node = { props: Record<string, any>; children: (Node | string)[] };
const all = (node: Node): Node[] => [node, ...node.children.flatMap((c) => (typeof c === 'string' ? [] : all(c)))];

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 50))));

async function draw() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <PostCard post={post} />
        <Watchlist />
      </QueryClientProvider>,
    );
  });
  await settle();
  const nodes = () => all(root.container as unknown as Node);
  const labelled = (label: string) => nodes().find((n) => n.props.accessibilityLabel === label);
  const tap = async (label: string) => {
    const button = labelled(label);
    if (!button) throw new Error(`no button "${label}"`);
    await act(async () => button.props.onClick({ stopPropagation() {} }));
    await settle();
  };
  const says = (text: string) => nodes().some((n) => n.children.includes(text));
  return { labelled, tap, says, close: () => act(async () => root.unmount()) };
}

const SAVE = 'Save Severance';
const UNSAVE = 'Take Severance off your saved shows';

describe('Save on a feed post', () => {
  beforeEach(() => {
    mockFail = false;
    mockOpenTitle.mockClear();
    mockEntry = { saved: false, favorite: false, status: null };
  });

  it('puts the show on the Watchlist without leaving the feed, and takes it off again', async () => {
    const card = await draw();
    expect(watchlist).toEqual([]);
    await card.tap(SAVE);
    expect(watchlist).toEqual(['Severance']);
    expect(mockOpenTitle).not.toHaveBeenCalled();
    await card.tap(UNSAVE);
    expect(watchlist).toEqual([]);
    expect(card.labelled(SAVE)).toBeTruthy();
    await card.close();
  }, 60_000);

  it.each(['watched', 'gave_up'])('brings back a show marked %s', async (status) => {
    mockEntry = { saved: false, favorite: true, status };
    const card = await draw();
    await card.tap(SAVE);
    expect(watchlist).toEqual(['Severance']);
    expect(mockEntry.favorite).toBe(true);
    await card.close();
  });

  it('leaves a show you have started on Continue watching', async () => {
    mockEntry = { saved: false, favorite: false, status: 'watching' };
    const card = await draw();
    await card.tap(SAVE);
    expect(mockEntry).toEqual({ saved: true, favorite: false, status: 'watching' });
    await card.close();
  });

  it('says so when saving fails', async () => {
    mockFail = true;
    const card = await draw();
    await card.tap(SAVE);
    expect(card.says("Couldn't save. Try again.")).toBe(true);
    expect(card.labelled(SAVE)).toBeTruthy();
    await card.close();
  });
});

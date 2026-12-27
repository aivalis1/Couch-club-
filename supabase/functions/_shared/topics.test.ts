import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DiscoveryProvider, ProviderTitle, TitleKind } from './providers/types.ts';
import { inferTopic, namedTopics, onTopic, TOPICS } from './topics.ts';
import { rowSuggestions } from './watch.ts';

const DOC = 99;
const mk = (id: string, name: string, over: Partial<ProviderTitle> = {}): ProviderTitle => ({
  provider: 'tmdb', externalId: id, kind: 'show', name, genres: [], genreIds: [DOC], popularity: 1, ...over,
});
const topic = (id: string) => TOPICS.find((t) => t.id === id)!;
const idsOf = (s: string, chip?: string) => namedTopics(s, chip).map((t) => t.id);
const names = (l: ProviderTitle[]) => l.map((t) => t.name).sort();

interface World {
  recs: ProviderTitle[];
  tagged?: ProviderTitle[];
  keywords?: Record<string, string[]>;
  seed?: Partial<ProviderTitle> & { keywords?: string[] };
}
const world = ({ recs, tagged = [], keywords = {}, seed = {} }: World): DiscoveryProvider => ({
  name: 'fake',
  recommendations: async (_k, _id, page = 1) => (page === 1 ? recs : []),
  searchKeywords: async (q) => [{ id: 1, name: q }],
  discoverByKeywords: async () => [],
  getDetails: async (kind: TitleKind, id: string) => ({ ...mk(id, 'Seed', { kind, ...seed }), offers: [], keywords: seed.keywords }),
  titleKeywords: async (_k, id) => keywords[id] ?? [],
  discoverTopic: async (kind, _ids, _genres, page = 1) => (page === 1 ? tagged.filter((t) => t.kind === kind) : []),
});
const seeds = [{ kind: 'show' as const, externalId: 's1' }, { kind: 'show' as const, externalId: 's2' }];

test('a row says what it is about by its name, then by its chip', () => {
  assert.deepEqual(idsOf('Nature'), ['nature']);
  assert.deepEqual(idsOf('World war 2', 'Nerdy Docs'), ['ww2'], 'not any war');
  assert.deepEqual(idsOf('Murder mysteries'), ['murder']);
  assert.deepEqual(idsOf('My picks', 'Travel docs'), ['travel', 'documentary']);
  assert.deepEqual(idsOf('guilty pleasures', 'guilty pleasures'), []);
  assert.deepEqual(idsOf('friends'), []);
});

test('what a title is about comes from its name, description or keywords', () => {
  assert.ok(onTopic(mk('1', 'Our Planet', { overview: 'Wildlife in stunning habitats.' }), topic('nature')));
  assert.ok(onTopic(mk('1', 'Baraka'), topic('nature'), ['nature']));
  assert.ok(!onTopic(mk('1', 'A Toxic Love Story', { overview: 'It asks about the nature of love.' }), topic('nature')));
  assert.ok(onTopic(mk('1', 'It Ends', { kind: 'movie', genreIds: [27] }), topic('horror')));
  assert.ok(!onTopic(mk('1', 'Only Murders in the Building', { genreIds: [35, 9648, 80] }), topic('horror')));
});

test('footage from around the world is not travel', () => {
  assert.ok(!onTopic(mk('1', 'Caught on Camera', { overview: 'Clips of ghosts from around the world.' }), topic('travel')));
  assert.ok(onTopic(mk('2', 'An Idiot Abroad', { overview: 'A reluctant traveller sees the wonders.' }), topic('travel')));
});

test('a Nature row gets nature, not just any documentary', async () => {
  const provider = world({
    recs: [
      mk('war', "Inside the President's War Room"),
      mk('dead', 'The Walking Dead: The Return'),
      mk('our', 'Our Planet', { overview: 'Wildlife around the globe.' }),
      mk('bar', 'Baraka'),
    ],
    keywords: { bar: ['nature'], dead: ['zombie'] },
    tagged: [mk('life', 'Life'), mk('fic', 'A drama tagged nature', { genreIds: [18] })],
  });
  for (const extra of [{}, { day: '2026-12-22' }, { round: 1, shown: [{ kind: 'show' as const, externalId: 'x' }] }]) {
    const out = await rowSuggestions(provider, { seeds, exclude: [], name: 'Nature', ...extra });
    assert.deepEqual(names(out), ['Baraka', 'Life', 'Our Planet']);
  }
});

test('nothing excluded or already shown comes back from the topic', async () => {
  const provider = world({ recs: [], tagged: [mk('a', 'Wild A'), mk('b', 'Wild B'), mk('c', 'Wild C')] });
  const out = await rowSuggestions(provider, {
    seeds, name: 'Nature', round: 1,
    exclude: [{ kind: 'show', externalId: 'a' }],
    shown: [{ kind: 'show', externalId: 'b' }],
  });
  assert.deepEqual(names(out), ['Wild C']);
});

test('an app that does not send the name gets the topic its loved titles share', async () => {
  const christmas = { genreIds: [35], keywords: ['christmas'], kind: 'movie' as const };
  const provider = world({
    seed: christmas,
    recs: [mk('p', 'Playdate', { kind: 'movie', genreIds: [35] }), mk('j', 'Jingle', { kind: 'movie', genreIds: [35], overview: 'A Christmas Eve toy hunt.' })],
  });
  const out = await rowSuggestions(provider, { seeds: seeds.map((s) => ({ ...s, kind: 'movie' as const })), exclude: [] });
  assert.deepEqual(names(out), ['Jingle']);
  assert.deepEqual(inferTopic([{ title: mk('1', 'Selling Sunset'), keywords: ['real estate'] }]), []);
});

test('a row whose topic finds nothing at all falls back to its genre', async () => {
  const out = await rowSuggestions(world({ recs: [mk('x', 'Mind Field')] }), { seeds, exclude: [], name: 'Nature' });
  assert.deepEqual(names(out), ['Mind Field']);
});

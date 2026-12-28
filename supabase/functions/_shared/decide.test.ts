import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { decide, type DecideAnswers, type DecideFilter, type DecideProvider, MOOD_RULES, parseDecideRequest } from './decide.ts';
import { TmdbProvider } from './providers/tmdb.ts';
import type { ProviderTitle, TitleKind } from './providers/types.ts';

const NOW = Date.parse('2026-12-22T00:00:00Z');
const many = (kind: TitleKind, prefix: string, n: number): ProviderTitle[] =>
  Array.from({ length: n }, (_, i) => ({ provider: 'tmdb', externalId: `${prefix}${i}`, kind, name: `${prefix}${i}`, genres: [], popularity: 0, posterPath: '/p.jpg' }));

function fake(answer: (kind: TitleKind, f: DecideFilter) => ProviderTitle[], lengths: Record<string, number | undefined> = {}) {
  const calls: { kind: TitleKind; f: DecideFilter }[] = [];
  const provider: DecideProvider = {
    searchKeywords: async (q) => [{ id: 7, name: q }, { id: 8, name: `${q} comedy` }],
    discoverForDecider: async (kind, f) => {
      calls.push({ kind, f });
      return f.page === 1 ? answer(kind, f) : [];
    },
    lengthOf: async (_kind, id) => lengths[id],
  };
  return { provider, calls };
}
const nowhere = { region: 'US', providerIds: { movie: [], show: [] } };
// Keeps every shuffle in order.
const still = () => 0.999;
const ask = (a: Partial<DecideAnswers>): DecideAnswers => ({ kind: 'movie', mood: 'laugh', length: 'any', era: 'any', ...a });

test('parseDecideRequest needs a known mood and falls back to any', () => {
  assert.deepEqual(parseDecideRequest({ kind: 'movie', mood: 'scare', length: 'short', era: 'new' }), { kind: 'movie', mood: 'scare', length: 'short', era: 'new' });
  assert.deepEqual(parseDecideRequest({ kind: 'x', mood: 'laugh', length: 3 }), { kind: 'any', mood: 'laugh', length: 'any', era: 'any' });
  assert.equal(parseDecideRequest({ mood: 'constructor' }), undefined);
  assert.equal(parseDecideRequest(null), undefined);
});

test('answers become filters', async () => {
  const { provider, calls } = fake((k) => many(k, 'a', 20), Object.fromEntries(many('movie', 'a', 20).map((t) => [t.externalId, 90])));
  const r = await decide(provider, ask({ length: 'short', era: 'classic' }), nowhere, undefined, NOW, still);
  assert.equal(r.results.length, 20);
  assert.deepEqual(r.relaxed, []);
  const f = calls[0].f;
  assert.deepEqual([f.genreIds, f.minMinutes, f.maxMinutes, f.from, f.to], [[35], 60, 100, undefined, '1999-12-31']);
});

test('either mixes films and shows, and scary shows use the exact keyword', async () => {
  const { provider, calls } = fake((k) => many(k, k, 5));
  const r = await decide(provider, ask({ kind: 'any', mood: 'scare' }), nowhere, undefined, NOW, still);
  assert.deepEqual(r.results.slice(0, 4).map((t) => t.kind), ['movie', 'show', 'movie', 'show']);
  assert.deepEqual(calls.find((c) => c.kind === 'show')!.f.keywordIds, [7]);
  assert.deepEqual(calls.find((c) => c.kind === 'movie')!.f.keywordIds, []);
});

test('too few results lets go of length, then age, then services, and says so', async () => {
  const where = { region: 'US', providerIds: { movie: [8], show: [8] } };
  const { provider } = fake((k, f) => (f.providerIds.length ? many(k, 'mine', 2) : many(k, 'all', 12)));
  const r = await decide(provider, ask({ length: 'long', era: 'new' }), where, undefined, NOW, still);
  assert.deepEqual(r.relaxed, ['length', 'era', 'services']);
  // What was on their services stays in front, once.
  assert.deepEqual(r.results.slice(0, 3).map((t) => t.externalId), ['mine0', 'mine1', 'all0']);
  assert.equal(r.results.length, 14);
  assert.equal(r.results.some((t) => t.fits), false);
});

test('stops letting go as soon as there is enough', async () => {
  const { provider } = fake((k, f) => many(k, f.minMinutes ? 'long' : 'any', f.minMinutes ? 1 : 20), { long0: 130 });
  const r = await decide(provider, ask({ length: 'long', era: 'new' }), nowhere, undefined, NOW, still);
  assert.deepEqual(r.relaxed, ['length']);
  // The one that fits everything is first, and the only one marked so.
  assert.deepEqual(r.results.filter((t) => t.fits).map((t) => t.externalId), ['long0']);
  assert.equal(r.results[0].externalId, 'long0');
});

test('their own services are kept while a few titles on them fit', async () => {
  const where = { region: 'US', providerIds: { movie: [8], show: [8] } };
  const { provider } = fake((k, f) => (f.providerIds.length ? many(k, 'mine', 4) : many(k, 'all', 20)));
  const r = await decide(provider, ask({}), where, undefined, NOW, still);
  assert.deepEqual([r.relaxed, r.results.length], [[], 4]);
});

test('a documentary is only offered to someone who wants to learn', async () => {
  for (const mood of Object.keys(MOOD_RULES)) {
    const { provider, calls } = fake((k) => many(k, k, 20));
    await decide(provider, ask({ kind: 'any', mood }), nowhere, undefined, NOW, still);
    for (const { kind, f } of calls) {
      assert.equal(f.withoutGenreIds.includes(99), mood !== 'learn', mood);
      // A mood can't ask for a genre and leave it out.
      assert.deepEqual(MOOD_RULES[mood][kind].filter((g) => f.withoutGenreIds.includes(g)), [], mood);
    }
  }
});

test('a TMDB failure is an error, not an empty answer', async () => {
  const provider: DecideProvider = { searchKeywords: async () => [], discoverForDecider: async () => Promise.reject(new Error('down')), lengthOf: async () => Promise.reject(new Error('down')) };
  await assert.rejects(decide(provider, ask({}), nowhere));
});

test('TMDB is asked for any of the genres, on the services, within the length', async () => {
  let url = '';
  const tmdb = new TmdbProvider('tok', async (u) => {
    url = u;
    return new Response(JSON.stringify({ results: [{ id: 1, title: 'Clue', genre_ids: [35], poster_path: '/c.jpg' }] }));
  });
  const [t] = await tmdb.discoverForDecider('movie', { genreIds: [9648, 53], keywordIds: [], withoutGenreIds: [], withoutKeywordIds: [5, 6], providerIds: [8, 9], region: 'us', maxMinutes: 100, to: '1999-12-31', language: 'en', page: 1 });
  assert.deepEqual([t.name, t.genreIds], ['Clue', [35]]);
  const q = new URL(url).searchParams;
  assert.equal(q.get('with_genres'), '9648|53');
  assert.equal(q.get('with_watch_providers'), '8|9');
  assert.equal(q.get('without_keywords'), '5,6');
  assert.equal(q.get('without_genres'), null);
  assert.equal(q.get('with_original_language'), 'en');
  assert.equal(q.get('vote_count.gte'), '500');
  assert.equal(q.get('watch_region'), 'US');
  assert.equal(q.get('with_runtime.lte'), '100');
  assert.equal(q.get('primary_release_date.lte'), '1999-12-31');
});

test('the app offers exactly the moods the server knows', () => {
  const app = readFileSync(new URL('../../../apps/mobile/src/lib/decide.ts', import.meta.url), 'utf8');
  const list = app.slice(app.indexOf('export const MOODS'), app.indexOf('export type Question'));
  assert.deepEqual([...list.matchAll(/value: '(\w+)'/g)].map((m) => m[1]), Object.keys(MOOD_RULES));
});

test('titles of another length, or an unknown one, are dropped even when TMDB lists them', async () => {
  const all = (minutes: number) => Object.fromEntries(many('movie', 'a', 25).map((t) => [t.externalId, minutes]));
  const film = await decide(fake((k) => many(k, 'a', 25), { ...all(95), a3: 114, a4: undefined }).provider, ask({ length: 'short' }), nowhere, undefined, NOW, still);
  assert.equal(film.results.length, 23);
  assert.ok(!film.results.some((t) => ['a3', 'a4'].includes(t.externalId)));
  // An hour-long drama is 43 minutes without its ads: not a quick episode.
  const shows = fake((k) => many(k, 'a', 25), { ...all(22), a3: 43, a4: 30 });
  const show = await decide(shows.provider, ask({ kind: 'show', length: 'short' }), nowhere, undefined, NOW, still);
  assert.deepEqual([show.results.length, show.results.some((t) => t.externalId === 'a3')], [24, false]);
  // TMDB isn't asked for shows by length: it would leave out most of them.
  assert.ok(shows.calls.every((c) => c.f.maxMinutes === undefined && c.f.minMinutes === undefined));
});

test('sexual titles are always left out, and romantic shows are live action', async () => {
  const { provider, calls } = fake((k) => many(k, k, 9));
  await decide(provider, ask({ kind: 'show', mood: 'romance' }), nowhere, undefined, NOW, still);
  assert.equal(calls[0].f.withoutKeywordIds.length, 4);
  assert.ok(calls[0].f.withoutGenreIds.includes(16));
});

test('only English and the country\'s own language are asked for', async () => {
  const languages = async (region: string) => {
    const { provider, calls } = fake((k) => many(k, k, 20));
    await decide(provider, ask({ kind: 'show', mood: 'guessing' }), { ...nowhere, region }, undefined, NOW);
    return [...new Set(calls.map((c) => c.f.language))];
  };
  assert.deepEqual(await languages('US'), ['en']);
  assert.deepEqual(await languages('MX'), ['en', 'es']);
});

test('the same answers bring another order and another page', async () => {
  const run = async (random: () => number) => {
    const { provider, calls } = fake((k) => many(k, k, 20));
    const { results } = await decide(provider, ask({}), nowhere, undefined, NOW, random);
    return { first: results[0].externalId, pages: calls.map((c) => c.f.page) };
  };
  const [a, b] = [await run(() => 0), await run(still)];
  assert.notEqual(a.first, b.first);
  assert.deepEqual([a.pages, b.pages], [[1, 2, 3], [1, 2, 5]]);
});

test('a title is checked against their services once, however much is let go', async () => {
  const checked: string[] = [];
  const { provider } = fake((k) => many(k, k, 5));
  const check = async (_kind: TitleKind, titles: ProviderTitle[]) => {
    checked.push(...titles.map((t) => t.externalId));
    return titles;
  };
  await decide(provider, ask({ length: 'long', era: 'new' }), { region: 'US', providerIds: { movie: [8], show: [8] } }, check, NOW);
  assert.equal(checked.length, 5);
});

test('TMDB is asked again when it says there were too many requests, but not for ever', async () => {
  const ask429 = async (refusals: number) => {
    let calls = 0;
    const tmdb = new TmdbProvider('tok', async () => new Response(JSON.stringify({ id: 1, title: 'Clue' }), { status: ++calls <= refusals ? 429 : 200 }), async () => {});
    return { result: await tmdb.getTitle('movie', '1').then((t) => t.name, () => 'failed'), calls };
  };
  assert.deepEqual(await ask429(2), { result: 'Clue', calls: 3 });
  assert.deepEqual(await ask429(9), { result: 'failed', calls: 4 });
});

test("a show's length is its typical episode, not its pilot or finale", async () => {
  const lengthOf = async (body: object) => new TmdbProvider('tok', async () => new Response(JSON.stringify({ id: 1, name: 'Friends', ...body }))).lengthOf('show', '1');
  const season = (...runtimes: (number | null)[]) => ({ 'season/1': { episodes: runtimes.map((runtime) => ({ runtime })) } });
  assert.equal(await lengthOf({ ...season(45, 22, 22, null, 23), last_episode_to_air: { runtime: 50 } }), 22);
  assert.equal(await lengthOf({ ...season(null, null), episode_run_time: [30], last_episode_to_air: { runtime: 50 } }), 30);
  assert.equal(await lengthOf({ last_episode_to_air: { runtime: 44 } }), 44);
  assert.equal(await lengthOf({ episode_run_time: [0] }), undefined);
});

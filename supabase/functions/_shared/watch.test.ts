import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DiscoveryProvider, Keyword, ProviderTitle, TitleKind } from './providers/types.ts';
import {
  keepStreamingOn,
  parseDetailsRequest,
  parseStartersRequest,
  parseSuggestionsRequest,
  parseTrendingFilter,
  parseTrendingPage,
  trendingOnServices,
  rowStarters,
  rowSuggestions,
  dailyMix,
  themeTerms,
} from './watch.ts';

const t = (kind: TitleKind, id: string, popularity = 0): ProviderTitle => ({
  provider: 'tmdb', externalId: id, kind, name: `${kind} ${id}`, genres: [], popularity,
});

function fake(over: Partial<DiscoveryProvider>): DiscoveryProvider {
  return {
    name: 'fake',
    recommendations: async () => [],
    searchKeywords: async () => [],
    discoverByKeywords: async () => [],
    getDetails: async () => { throw new Error('unused'); },
    ...over,
  };
}

test('suggestions favour titles several loved titles point to, and skip seeds and exclusions', async () => {
  const recs: Record<string, ProviderTitle[]> = {
    '1': [t('show', '9'), t('show', '2'), t('show', '5'), t('show', '7')],
    '2': [t('show', '1'), t('show', '7'), t('movie', '5')],
  };
  const provider = fake({ recommendations: async (_k, id) => recs[id] ?? [] });
  const out = await rowSuggestions(provider, {
    seeds: [{ kind: 'show', externalId: '1' }, { kind: 'show', externalId: '2' }],
    exclude: [{ kind: 'show', externalId: '9' }],
  });
  const keys = out.map((x) => `${x.kind}:${x.externalId}`);
  assert.equal(keys[0], 'show:7', 'recommended by both seeds');
  assert.ok(!keys.includes('show:1') && !keys.includes('show:2'), 'seeds left out');
  assert.ok(!keys.includes('show:9'), 'not-for-me left out');
  assert.ok(keys.includes('show:5') && keys.includes('movie:5'), 'a show and a film with the same id are different titles');
});

test('refresh skips what was shown, reads page 2, then follows the earlier picks', async () => {
  const calls: string[] = [];
  const provider = fake({
    recommendations: async (_k, id, page = 1) => {
      calls.push(`${id}@${page}`);
      if (id === '1' && page === 1) return [t('show', '10'), t('show', '11')];
      if (id === '1' && page === 2) return [t('show', '12')];
      if (id === '10') return [t('show', '20'), t('show', '12')];
      return [];
    },
  });
  const seeds = [{ kind: 'show' as const, externalId: '1' }];
  const first = await rowSuggestions(provider, { seeds, exclude: [], shown: [], round: 0 });
  assert.deepEqual(first.map((x) => x.externalId), ['10', '11']);
  assert.deepEqual(calls, ['1@1'], 'the first picks read one page');

  calls.length = 0;
  const shown = first.map(({ kind, externalId }) => ({ kind, externalId }));
  const next = await rowSuggestions(provider, { seeds, exclude: [], shown, round: 1 });
  const ids = next.map((x) => x.externalId);
  assert.ok(!ids.includes('10') && !ids.includes('11'), 'nothing already shown comes back');
  assert.deepEqual(ids, ['12', '20'], 'page 2 first, then what the earlier picks point to');
  assert.ok(calls.includes('1@2') && calls.includes('10@1'));
});

test('one failing seed does not sink the row', async () => {
  const provider = fake({
    recommendations: async (_k, id) => {
      if (id === 'bad') throw new Error('boom');
      return [t('movie', '3')];
    },
  });
  const out = await rowSuggestions(provider, { seeds: [{ kind: 'movie', externalId: 'bad' }, { kind: 'movie', externalId: 'ok' }], exclude: [] });
  assert.deepEqual(out.map((x) => x.externalId), ['3']);
});

test('requests are validated', () => {
  assert.equal(parseSuggestionsRequest({ seeds: [] }), undefined);
  assert.equal(parseSuggestionsRequest(null), undefined);
  assert.deepEqual(parseSuggestionsRequest({ seeds: [{ kind: 'show', externalId: '1' }, { kind: 'x', externalId: '2' }] }), {
    seeds: [{ kind: 'show', externalId: '1' }],
    exclude: [],
    shown: [],
    round: 0,
    day: undefined,
    friendLoved: [],
  });
  assert.equal(parseSuggestionsRequest({ seeds: [{ kind: 'show', externalId: '1' }], day: '2026-12-17' })?.day, '2026-12-17');
  assert.equal(parseSuggestionsRequest({ seeds: [{ kind: 'show', externalId: '1' }], day: 'tomorrow' })?.day, undefined);
  assert.equal(parseSuggestionsRequest({ seeds: [{ kind: 'show', externalId: '1' }], round: 999 })?.round, 20);
  assert.equal(parseSuggestionsRequest({ seeds: [{ kind: 'show', externalId: '1' }], round: -3 })?.round, 0);
  assert.equal(parseTrendingPage({}), undefined, 'no kind: both rows, first page');
  assert.deepEqual(parseTrendingPage({ kind: 'movie', page: 3 }), { kind: 'movie', page: 3 });
  assert.deepEqual(parseTrendingPage({ kind: 'show', page: 500 }), { kind: 'show', page: 20 });
  assert.equal(parseStartersRequest({ theme: ' a ' }), undefined);
  assert.deepEqual(parseStartersRequest({ theme: '  Murder   mysteries ' }), { theme: 'Murder mysteries', page: 1 });
  assert.deepEqual(parseStartersRequest({ theme: 'Heists', page: 3 }), { theme: 'Heists', page: 3 });
  assert.deepEqual(parseStartersRequest({ theme: 'Heists', page: 99 }), { theme: 'Heists', page: 10 });
  assert.deepEqual(parseDetailsRequest({ kind: 'movie', externalId: '7', country: 'gb' }), { kind: 'movie', externalId: '7', country: 'GB' });
  assert.equal(parseDetailsRequest({ kind: 'movie', externalId: '../x' }), undefined);
});

test('theme terms drop filler words', () => {
  assert.deepEqual(themeTerms('Murder mysteries'), ['murder mysteries', 'murder', 'mysteries']);
  assert.deepEqual(themeTerms('Nerdy docs and shows'), ['nerdy docs', 'nerdy', 'docs']);
});

test('starters come from keywords that match the row name, shows and films mixed', async () => {
  const searched: string[] = [];
  const keywords: Record<string, Keyword[]> = {
    'murder mysteries': [],
    murder: [{ id: 1, name: 'murder' }, { id: 2, name: 'murder of a child' }],
    mysteries: [{ id: 3, name: 'mystery' }],
  };
  let usedIds: number[] = [];
  const provider = fake({
    searchKeywords: async (q) => { searched.push(q); return keywords[q] ?? []; },
    discoverByKeywords: async (kind, ids) => { usedIds = ids; return kind === 'show' ? [t('show', 's1'), t('show', 's2')] : [t('movie', 'm1')]; },
  });
  const out = await rowStarters(provider, 'Murder mysteries');
  assert.deepEqual(usedIds, [1, 3], 'exact keyword matches, singular form allowed');
  assert.deepEqual(out.map((x) => x.externalId), ['s1', 'm1', 's2']);
  assert.ok(searched.includes('murder mysteries'));
});

test('no matching keywords means no starters', async () => {
  assert.deepEqual(await rowStarters(fake({}), 'zzzz'), []);
});

test('trending filter keeps only service ids and a two-letter country', () => {
  assert.deepEqual(parseTrendingFilter(null), { services: [], country: 'US' });
  assert.deepEqual(parseTrendingFilter({ services: ['netflix', 'netflix', 7, 'Bad Id!', 'disney+'], country: 'gb' }), {
    services: ['netflix', 'disney+'],
    country: 'GB',
  });
  assert.equal(parseTrendingFilter({ country: 'USA' }).country, 'US');
});

test('trending on services: trending titles on the services first, then recent ones, each once', () => {
  const a = t('show', '1'), b = t('show', '2'), c = t('show', '3'), d = t('show', '4');
  // b and c trend, but only c is on the services; d is recent on them.
  const out = trendingOnServices([b, c], [a, c, d], [d, c, a]);
  assert.deepEqual(out.map((x) => x.externalId), ['3', '4', '1']);
});

test('trending on services keeps only titles that really stream on them', async () => {
  const where: Record<string, number[]> = { '1': [8], '2': [283], '3': [283, 15], '4': [] };
  const seen: string[] = [];
  const out = await keepStreamingOn([t('show', '1'), t('show', '2'), t('show', '3'), t('show', '4'), t('show', '5')], [8, 15], async (x) => {
    seen.push(x.externalId);
    if (x.externalId === '5') throw new Error('TMDB down');
    return where[x.externalId];
  }, 100, 2);
  assert.deepEqual(out.map((x) => x.externalId), ['1', '3']);
  assert.deepEqual(seen, ['1', '2', '3', '4', '5']);
  assert.deepEqual((await keepStreamingOn([t('show', '1'), t('show', '3')], [8, 15], async (x) => where[x.externalId], 1)).map((x) => x.externalId), ['1']);
});

const mk = (id: string, kind: TitleKind = 'movie', year = 2010): ProviderTitle => ({ ...t(kind, id), year });
const pool = (n: number) => Array.from({ length: n }, (_, i) => ({ title: mk(`p${i}`), score: 1 / (i + 3) }));

const front = (titles: ProviderTitle[], n = 8) => titles.slice(0, n).map((x) => x.externalId);

test('the daily mix is the same all day and different the next', () => {
  const p = pool(80);
  const today = dailyMix(p, '2026-12-17', 'row', new Set());
  assert.equal(today.length, 20);
  assert.equal(new Set(today.map((x) => x.externalId)).size, 20, 'no repeats');
  assert.deepEqual(front(dailyMix(p, '2026-12-17', 'row', new Set())), front(today));
  const tomorrow = dailyMix(p, '2026-12-18', 'row', new Set());
  assert.notDeepEqual(front(tomorrow), front(today));
});

test('the front of the row does not repeat within a week', () => {
  const p = pool(90);
  const start = Math.floor(Date.parse('2026-12-17') / 86_400_000 / 7) * 7;
  const week = Array.from({ length: 7 }, (_, i) => new Date((start + i) * 86_400_000).toISOString().slice(0, 10));
  const leads = week.flatMap((d) => front(dailyMix(p, d, 'row', new Set()), 3));
  assert.equal(new Set(leads).size, leads.length);
});

test('friends\' loves and new releases lead the mix', () => {
  const p = [...pool(40), { title: mk('new', 'show', 2026), score: 0.01 }];
  const out = dailyMix(p, '2026-12-17', 'row', new Set(['movie:p30']));
  assert.equal(out[0].externalId, 'p30');
  assert.equal(out[1].externalId, 'new');
});

test('with a day, first picks read two pages and still skip exclusions', async () => {
  const pages: number[] = [];
  const provider = fake({
    recommendations: async (_k, id, page = 1) => {
      pages.push(page);
      return id === 's' ? Array.from({ length: 20 }, (_, i) => mk(`${page}-${i}`)) : [];
    },
  });
  const out = await rowSuggestions(provider, {
    seeds: [{ kind: 'movie', externalId: 's' }],
    exclude: [{ kind: 'movie', externalId: '1-0' }],
    day: '2026-12-17',
  });
  assert.ok(pages.includes(2));
  assert.equal(out.length, 20);
  assert.ok(!out.some((x) => x.externalId === '1-0'));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DiscoveryProvider, Keyword, ProviderTitle, TitleKind } from './providers/types.ts';
import {
  parseDetailsRequest,
  parseStartersRequest,
  parseSuggestionsRequest,
  rowStarters,
  rowSuggestions,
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
  });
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

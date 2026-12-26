import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inLanguages, languagesFor, namedLanguages, rowLanguages } from './languages.ts';
import type { DiscoveryProvider, ProviderTitle, TitleKind } from './providers/types.ts';
import { rowStarters, rowSuggestions } from './watch.ts';

const mk = (id: string, language: string, over: Partial<ProviderTitle> = {}): ProviderTitle => ({
  provider: 'tmdb', externalId: id, kind: 'movie', name: id, genres: [], genreIds: [35], popularity: 1, language, ...over,
});

test('picks come in the language of the country unless the row says otherwise', () => {
  assert.deepEqual(languagesFor('US'), ['en']);
  assert.deepEqual(languagesFor('gr'), ['en', 'el']);
  assert.deepEqual(namedLanguages('K-dramas'), ['ko']);
  assert.deepEqual(namedLanguages('Best anime'), ['ja']);
  assert.equal(namedLanguages('Foreign films'), 'any');
  assert.equal(namedLanguages('Comedy'), undefined);
  assert.equal(rowLanguages('Foreign films', 'US'), undefined);
  assert.ok(inLanguages({ language: undefined }, ['en']));
});

test('a language counts once a third of the loved titles are in it', () => {
  const seeds = (...l: string[]) => l.map((language) => ({ language }));
  assert.deepEqual(rowLanguages('Mob', 'US', seeds('en', 'en', 'en', 'ja')), ['en']);
  assert.deepEqual(rowLanguages('friends', 'US', seeds('en', 'ko', 'ko')), ['en', 'ko']);
});

const catalogue = [
  mk('Airplane!', 'en'), mk('Panda Plan', 'zh'), mk('Extreme Job', 'ko'), mk('Heat', 'en', { genreIds: [80, 18] }),
  mk('Cheers', 'en', { kind: 'show' }), mk('Gokusen', 'ja', { kind: 'show' }),
];
const provider = (seed: Partial<ProviderTitle>): DiscoveryProvider => ({
  name: 'fake',
  recommendations: async () => [mk('A comedian documentary', 'en', { genreIds: [99] }), mk('Shaolin Soccer', 'cn')],
  searchKeywords: async () => [],
  discoverByKeywords: async () => [],
  getDetails: async (kind: TitleKind, id: string) => ({ ...mk(id, 'en', { kind, ...seed }), offers: [] }),
  discoverTopic: async (kind, _ids, genres, _page, language) =>
    catalogue.filter((t) => t.kind === kind && (!language || t.language === language) && genres.every((g) => t.genreIds?.includes(g))),
});
const names = (l: ProviderTitle[]) => [...new Set(l.map((t) => t.name))].sort();

test('ideas for a Comedy row are comedies in English', async () => {
  assert.deepEqual(names(await rowStarters(provider({}), 'Comedy')), ['Airplane!', 'Cheers']);
  assert.deepEqual(names(await rowStarters(provider({}), 'Comedy movies')), ['Airplane!']);
  assert.deepEqual(names(await rowStarters(provider({}), 'Korean comedy')), ['Extreme Job']);
});

test('a Comedy row stays comedy even when it learned from documentaries', async () => {
  const seeds = [{ kind: 'movie' as const, externalId: 's' }];
  const out = await rowSuggestions(provider({ genreIds: [99] }), { seeds, exclude: [], name: 'Comedy', day: '2026-12-26' });
  assert.deepEqual(names(out), ['Airplane!', 'Cheers']);
});

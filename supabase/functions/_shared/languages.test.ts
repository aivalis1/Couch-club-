import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inLanguages, languagesFor, namedLanguages, rowLanguages } from './languages.ts';
import { moodSearch } from './moods.ts';
import { TmdbProvider } from './providers/tmdb.ts';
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

test('a language counts once most of the loved titles are in it', () => {
  const seeds = (...l: string[]) => l.map((language) => ({ language }));
  assert.deepEqual(rowLanguages('Mob', 'US', seeds('en', 'en', 'en', 'ja')), ['en']);
  assert.deepEqual(rowLanguages('Comedy', 'US', seeds('en', 'fr')), ['en'], 'one French documentary is not a French row');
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

// TMDB answering every list with one title in each language, whatever was asked for.
const worldwide = new TmdbProvider('token', async (url) => {
  const u = new URL(url);
  const kind = u.pathname.includes('/tv') ? 'tv' : 'movie';
  const page = Number(u.searchParams.get('page') ?? 1);
  const results = ['en', 'ko', 'ja', 'zh', 'cn', 'hi', 'th'].map((l, i) => ({
    id: page * 100 + i, name: l, title: l, original_language: l, overview: 'A murder at Christmas.', genre_ids: [35, 80, 99], popularity: 100 - i,
  }));
  const body = u.pathname.includes('/search/keyword')
    ? { results: [{ id: 1, name: u.searchParams.get('query') }] }
    : /\/(movie|tv)\/\d+$/.test(u.pathname)
      ? { id: 7, name: 'Seed', title: 'Seed', original_language: 'en', genres: [{ id: 35, name: 'Comedy' }] }
      : { results };
  return new Response(JSON.stringify({ ...body, kind }));
});

test('nothing that suggests titles brings other languages unasked', async () => {
  const seeds = [{ kind: 'movie' as const, externalId: '7' }, { kind: 'show' as const, externalId: '7' }];
  const lists: Record<string, ProviderTitle[]> = {};
  for (const name of ['Comedy', 'Christmas', 'Murder mysteries', 'guilty pleasures', 'Theo stuff']) {
    lists[`ideas for ${name}`] = await rowStarters(worldwide, name);
    for (const round of [0, 1, 2]) {
      const shown = round ? [{ kind: 'movie' as const, externalId: '999' }] : [];
      lists[`${name} refresh ${round}`] = await rowSuggestions(worldwide, { seeds, exclude: [], name, chip: name, round, shown, day: '2026-12-26' });
    }
  }
  lists['an old app'] = await rowSuggestions(worldwide, { seeds, exclude: [], day: '2026-12-26' });
  const mood = await moodSearch(worldwide, 'funny murder');
  lists.mood = [...mood.shows, ...mood.movies];
  for (const [what, list] of Object.entries(lists)) {
    assert.deepEqual([...new Set(list.map((t) => t.language))], ['en'], what);
  }
});

test('every function that suggests titles follows the language rule', () => {
  // These look up titles someone named or picked, so any language is right.
  const lookups = ['catalog-import', 'share-card', 'title-info', 'title-search'];
  const root = new URL('../', import.meta.url);
  const seen = new Set<string>();
  // Follows a file's own imports, as the rule can sit in the shared code it uses.
  const usesRule = (file: URL): boolean => {
    if (file.pathname.endsWith('/languages.ts')) return true;
    if (seen.has(file.href) || file.pathname.includes('/providers/')) return false;
    seen.add(file.href);
    return [...readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)].some(([, path]) => usesRule(new URL(path, file)));
  };
  for (const name of readdirSync(root)) {
    const index = new URL(`${name}/index.ts`, root);
    if (lookups.includes(name) || !existsSync(index) || !readFileSync(index, 'utf8').includes('TmdbProvider')) continue;
    seen.clear();
    assert.ok(usesRule(index), `${name} suggests titles without _shared/languages.ts`);
  }
});

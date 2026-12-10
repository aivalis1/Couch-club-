import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type DiscoverFilter, type MoodProvider, moodSearch, parseMood } from './moods.ts';
import type { Keyword, ProviderTitle, TitleKind } from './providers/types.ts';

const t = (kind: TitleKind, id: string): ProviderTitle => ({
  provider: 'tmdb', externalId: id, kind, name: `${kind} ${id}`, genres: [], popularity: 0,
});
const many = (kind: TitleKind, prefix: string, n = 6) => Array.from({ length: n }, (_, i) => t(kind, `${prefix}${i}`));

const KEYWORDS: Record<string, Keyword[]> = {
  murder: [{ id: 9826, name: 'murder' }, { id: 1, name: 'murder of a child' }],
  'time travel': [{ id: 4379, name: 'time travel' }],
  horror: [{ id: 315058, name: 'horror' }],
  heist: [{ id: 10051, name: 'heist' }],
};

function fake(discover: (kind: TitleKind, f: DiscoverFilter) => ProviderTitle[]) {
  const calls: { kind: TitleKind; filter: DiscoverFilter }[] = [];
  const provider: MoodProvider = {
    searchKeywords: async (q) => KEYWORDS[q] ?? [],
    discover: async (kind, filter) => {
      calls.push({ kind, filter });
      return discover(kind, filter);
    },
  };
  return { provider, calls };
}

test('parseMood splits genres from other words and drops filler', () => {
  const m = parseMood('Funny murder mystery shows');
  assert.deepEqual(m.genres.map((g) => g.label), ['Comedy', 'Mystery']);
  assert.deepEqual(m.words, ['murder']);
  assert.equal(m.only, 'show');
  assert.equal(parseMood('scary movies').only, 'movie');
  assert.deepEqual(parseMood('sci-fi').genres.map((g) => g.label), ['Sci-fi']);
  assert.deepEqual(parseMood('science fiction').genres.map((g) => g.label), ['Sci-fi']);
  assert.deepEqual(parseMood('true crime').genres.map((g) => g.label), ['Crime', 'Documentary']);
  assert.deepEqual(parseMood('time travel').words, ['time', 'travel']);
});

test('murder mystery: Mystery genre plus the murder keyword, as shows and films', async () => {
  const { provider, calls } = fake((kind) => many(kind, 'x'));
  const out = await moodSearch(provider, 'murder mystery');
  assert.deepEqual(out.understood, ['Mystery', 'murder']);
  assert.equal(out.shows.length, 6);
  assert.equal(out.movies.length, 6);
  const show = calls.find((c) => c.kind === 'show')!;
  assert.deepEqual(show.filter.genreIds, [9648]);
  assert.deepEqual(show.filter.keywordIds, [9826], 'only the exact keyword, not "murder of a child"');
});

test('a phrase TMDB knows as one keyword is used whole', async () => {
  const { provider, calls } = fake((kind) => many(kind, 'x'));
  const out = await moodSearch(provider, 'time travel');
  assert.deepEqual(out.understood, ['time travel']);
  assert.deepEqual(calls[0].filter.keywordIds, [4379]);
});

test('horror shows: shows have no horror genre, so it becomes a keyword', async () => {
  const { provider, calls } = fake((kind) => many(kind, 'x'));
  const out = await moodSearch(provider, 'horror shows');
  assert.equal(out.movies.length, 0, 'asked for shows only');
  const show = calls.find((c) => c.kind === 'show')!;
  assert.deepEqual(show.filter.genreIds, []);
  assert.deepEqual(show.filter.keywordIds, [315058]);
});

test('too narrow widens to the keywords alone', async () => {
  const { provider } = fake((kind, f) => (f.genreIds.length && f.keywordIds.length ? [t(kind, 'only')] : many(kind, 'w')));
  const out = await moodSearch(provider, 'heist comedy');
  assert.equal(out.shows[0].externalId, 'only');
  assert.equal(out.shows.length, 7);
});

test('a title name with no mood in it finds nothing, so Search shows only title matches', async () => {
  const { provider, calls } = fake((kind) => many(kind, 'x'));
  const out = await moodSearch(provider, 'Breaking Bad');
  assert.deepEqual(out, { understood: [], shows: [], movies: [] });
  assert.equal(calls.length, 0);
});

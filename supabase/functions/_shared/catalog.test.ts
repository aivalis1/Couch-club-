import assert from 'node:assert/strict';
import { test } from 'node:test';

import { importTitle, parseImportRequest } from './catalog.ts';
import { bearerToken, readParam } from './http.ts';
import type { MetadataProvider, ProviderTitle } from './providers/types.ts';

test('parseImportRequest accepts movies and shows with a plain provider id', () => {
  assert.deepEqual(parseImportRequest({ kind: 'show', externalId: '1234' }), { kind: 'show', externalId: '1234' });
  assert.equal(parseImportRequest({ kind: 'person', externalId: '1' }), undefined);
  assert.equal(parseImportRequest({ kind: 'movie', externalId: '../secrets' }), undefined);
  assert.equal(parseImportRequest({ kind: 'movie', externalId: 12 }), undefined);
  assert.equal(parseImportRequest(null), undefined);
});

test('importTitle saves what the provider says, not what the app sent', async () => {
  const fromProvider: ProviderTitle = {
    provider: 'tmdb', externalId: '7', kind: 'show', name: 'Grand Designs', year: 1999, genres: [], popularity: 3,
  };
  const provider: MetadataProvider = {
    name: 'tmdb',
    searchTitles: async () => [],
    getTitle: async (kind, id) => {
      assert.deepEqual([kind, id], ['show', '7']);
      return fromProvider;
    },
  };
  const saved: ProviderTitle[] = [];
  const id = await importTitle(provider, async (t) => (saved.push(t), 'uuid-1'), { kind: 'show', externalId: '7' });
  assert.equal(id, 'uuid-1');
  assert.deepEqual(saved, [fromProvider]);
});

test('importTitle refuses a title with no name', async () => {
  const provider: MetadataProvider = {
    name: 'tmdb',
    searchTitles: async () => [],
    getTitle: async () => ({ provider: 'tmdb', externalId: '1', kind: 'movie', name: '', genres: [], popularity: 0 }),
  };
  await assert.rejects(importTitle(provider, async () => 'x', { kind: 'movie', externalId: '1' }));
});

test('readParam reads GET query strings and POST bodies', async () => {
  assert.equal(await readParam(new Request('https://x/f?q=war'), 'q'), 'war');
  const post = new Request('https://x/f', { method: 'POST', body: JSON.stringify({ q: 'docs' }) });
  assert.equal(await readParam(post, 'q'), 'docs');
  const bad = new Request('https://x/f', { method: 'POST', body: 'not json' });
  assert.equal(await readParam(bad, 'q'), undefined);
});

test('bearerToken reads the Authorization header', () => {
  assert.equal(bearerToken(new Request('https://x', { headers: { Authorization: 'Bearer abc' } })), 'abc');
  assert.equal(bearerToken(new Request('https://x')), undefined);
});

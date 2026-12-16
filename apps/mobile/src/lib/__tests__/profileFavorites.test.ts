import { fromFavorites, MAX_FAVORITES, toFavorites } from '../profileApi';

describe('profile favorites', () => {
  it('round-trips a pick', () => {
    const t = { kind: 'show' as const, externalId: '1399', name: 'Thrones', year: 2011, posterPath: '/abc.jpg' };
    expect(toFavorites(fromFavorites([t]))).toEqual([t]);
  });

  it('skips anything malformed and drops odd poster paths', () => {
    const out = toFavorites([
      null,
      { kind: 'sport', id: '1', name: 'x' },
      { kind: 'movie', id: 5, name: 'x' },
      { kind: 'movie', id: '7', name: 'Film', poster: 'https://evil.example/x.jpg' },
    ]);
    expect(out).toEqual([{ kind: 'movie', externalId: '7', name: 'Film', year: undefined, posterPath: undefined }]);
  });

  it('keeps at most six', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ kind: 'show', id: String(i), name: `S${i}` }));
    expect(toFavorites(many)).toHaveLength(MAX_FAVORITES);
    expect(toFavorites('nope')).toEqual([]);
  });
});

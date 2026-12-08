import { findShelf, posterUrl, searchResultKey, toCategories, type CategoryRow } from '../catalog';

const rows: CategoryRow[] = [
  {
    id: 'c2',
    name: 'Comfort rewatches',
    position: 1,
    shelves: [{ id: 's3', name: 'Sitcoms', position: 0, shelf_items: [] }],
  },
  {
    id: 'c1',
    name: 'Nerdy docs',
    position: 0,
    shelves: [
      {
        id: 's2',
        name: 'Architecture docs',
        position: 1,
        shelf_items: null,
      },
      {
        id: 's1',
        name: 'WW2 docs',
        position: 0,
        shelf_items: [
          { position: 1, added_at: '2026-12-01T00:00:00Z', titles: { id: 't2', kind: 'movie', name: 'They Shall Not Grow Old', year: 2018, poster_path: null } },
          { position: 0, added_at: '2026-12-02T00:00:00Z', titles: { id: 't3', kind: 'show', name: 'Apocalypse', year: null, poster_path: '/a.jpg' } },
          { position: 0, added_at: '2026-12-01T00:00:00Z', titles: { id: 't1', kind: 'show', name: 'The World at War', year: 1973, poster_path: '/w.jpg' } },
          { position: 2, added_at: '2026-12-01T00:00:00Z', titles: null },
        ],
      },
    ],
  },
];

describe('toCategories', () => {
  const board = toCategories(rows);

  it('orders categories, shelves and titles by position', () => {
    expect(board.map((c) => c.name)).toEqual(['Nerdy docs', 'Comfort rewatches']);
    expect(board[0].shelves.map((s) => s.name)).toEqual(['WW2 docs', 'Architecture docs']);
  });

  it('breaks position ties by when the title was added, and skips missing titles', () => {
    expect(board[0].shelves[0].items.map((t) => t.id)).toEqual(['t1', 't3', 't2']);
  });

  it('keeps empty shelves for the editor', () => {
    expect(board[0].shelves[1].items).toEqual([]);
    expect(board[1].shelves[0].items).toEqual([]);
  });

  it('builds TMDB poster URLs and drops null years', () => {
    const [first, second] = board[0].shelves[0].items;
    expect(first.posterUrl).toBe('https://image.tmdb.org/t/p/w342/w.jpg');
    expect(second.year).toBeUndefined();
    expect(board[0].shelves[0].items[2].posterUrl).toBeUndefined();
  });

  it('finds a shelf with its category', () => {
    expect(findShelf(board, 's3')?.category.name).toBe('Comfort rewatches');
    expect(findShelf(board, 'nope')).toBeUndefined();
  });
});

describe('posterUrl', () => {
  it('handles sizes and paths without a leading slash', () => {
    expect(posterUrl('x.jpg', 'w185')).toBe('https://image.tmdb.org/t/p/w185/x.jpg');
    expect(posterUrl(null)).toBeUndefined();
  });
});

it('search result keys tell a film and a show with the same id apart', () => {
  expect(searchResultKey({ provider: 'tmdb', kind: 'movie', externalId: '1' })).not.toBe(
    searchResultKey({ provider: 'tmdb', kind: 'show', externalId: '1' }),
  );
});

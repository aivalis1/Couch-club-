import { pickUpNext, toBoardRows, type Category } from '../board';

const board: Category[] = [
  {
    id: 'b',
    name: 'Second',
    position: 1,
    shelves: [{ id: 's3', name: 'Only shelf', position: 0, items: [{ id: 'x', name: 'X', kind: 'movie' }] }],
  },
  {
    id: 'a',
    name: 'First',
    position: 0,
    shelves: [
      { id: 's2', name: 'Later', position: 1, items: [{ id: 'y', name: 'Y', kind: 'show', newEpisodeAt: '2026-11-01' }] },
      { id: 's1', name: 'Empty', position: 0, items: [] },
      { id: 's0', name: 'Newest', position: 2, items: [{ id: 'z', name: 'Z', kind: 'show', newEpisodeAt: '2026-11-20' }] },
    ],
  },
];

describe('toBoardRows', () => {
  it('orders categories and shelves by position and drops empty shelves', () => {
    expect(toBoardRows(board).map((r) => r.key)).toEqual(['a:s2', 'a:s0', 'b:s3']);
  });
});

describe('pickUpNext', () => {
  it('picks the title with the most recent new episode', () => {
    expect(pickUpNext(toBoardRows(board))?.id).toBe('z');
  });

  it('falls back to the first title when nothing new has aired', () => {
    const rows = toBoardRows([board[0]]);
    expect(pickUpNext(rows)?.id).toBe('x');
  });

  it('returns undefined for an empty board', () => {
    expect(pickUpNext([])).toBeUndefined();
  });
});

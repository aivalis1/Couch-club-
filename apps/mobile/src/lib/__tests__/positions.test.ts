import { moveAndRenumber, nextPosition, reorder } from '../positions';

const list = [
  { id: 'a', position: 0 },
  { id: 'b', position: 1 },
  { id: 'c', position: 2 },
];

describe('moveAndRenumber', () => {
  it('swaps neighbours and saves only what changed', () => {
    expect(moveAndRenumber(list, 2, -1)).toEqual([
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ]);
  });

  it('ignores moves past either end', () => {
    expect(moveAndRenumber(list, 0, -1)).toEqual([]);
    expect(moveAndRenumber(list, 2, 1)).toEqual([]);
  });

  it('repairs gaps and duplicate positions while moving', () => {
    const messy = [
      { id: 'a', position: 0 },
      { id: 'b', position: 0 },
      { id: 'c', position: 7 },
    ];
    // b is already at 0, so it is not saved again.
    expect(moveAndRenumber(messy, 0, 1)).toEqual([
      { id: 'a', position: 1 },
      { id: 'c', position: 2 },
    ]);
  });
});

it('reorder leaves the list alone for out-of-range moves', () => {
  expect(reorder(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  expect(reorder(['a', 'b'], 1, -1)).toEqual(['b', 'a']);
});

it('nextPosition goes after the highest position', () => {
  expect(nextPosition([])).toBe(0);
  expect(nextPosition([{ position: 4 }, { position: 1 }])).toBe(5);
});

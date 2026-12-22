import { justOut, noteRow } from '../rowNews';

test('just out runs from release day to 30 days later, never before', () => {
  expect(justOut('2026-12-22', '2026-12-22')).toBe(true);
  expect(justOut('2026-11-22', '2026-12-22')).toBe(true);
  expect(justOut('2026-11-21', '2026-12-22')).toBe(false);
  expect(justOut('2026-12-23', '2026-12-22')).toBe(false);
  expect(justOut(undefined, '2026-12-22')).toBe(false);
  expect(justOut('soon', '2026-12-22')).toBe(false);
});

test('nothing is new the first time a row is seen', () => {
  expect(noteRow(undefined, '2026-12-22', ['a', 'b'])).toEqual({ day: '2026-12-22', known: ['a', 'b'], fresh: [] });
});

test('what joins the row is new that day, and not the next', () => {
  const one = noteRow(undefined, '2026-12-22', ['a', 'b']);
  const two = noteRow(one, '2026-12-23', ['a', 'c']);
  expect(two.fresh).toEqual(['c']);
  // Opening again the same day keeps the tag, and changes nothing.
  expect(noteRow(two, '2026-12-23', ['a', 'c'])).toBe(two);
  const three = noteRow(two, '2026-12-24', ['a', 'c', 'd']);
  expect(three.fresh).toEqual(['d']);
  expect(three.known).toEqual(['a', 'b', 'c']);
});

test('a title that comes back after a rest is not new again', () => {
  const one = noteRow(undefined, '2026-12-22', ['a', 'b']);
  const two = noteRow(one, '2026-12-23', ['a']);
  expect(noteRow(two, '2026-12-24', ['a', 'b']).fresh).toEqual([]);
});

test('refreshed picks and your own titles are remembered, not counted as new', () => {
  const one = noteRow(undefined, '2026-12-22', ['a']);
  const two = noteRow(one, '2026-12-22', [], ['x', 'y']);
  expect(two.fresh).toEqual([]);
  expect(noteRow(two, '2026-12-23', ['a', 'x', 'z']).fresh).toEqual(['z']);
});

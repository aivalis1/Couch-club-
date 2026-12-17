import { nextRound } from '../refresh';

const ref = (id: string) => ({ kind: 'show' as const, externalId: id });

test('each refresh moves one round on and remembers what was on screen, once each', () => {
  const one = nextRound({ round: 0, seen: [] }, [ref('1'), ref('2'), { ...ref('2'), kind: 'movie' as const }]);
  expect(one.round).toBe(1);
  expect(one.seen).toEqual([ref('1'), ref('2'), { kind: 'movie', externalId: '2' }]);
  const two = nextRound(one, [ref('2'), ref('3')]);
  expect(two.round).toBe(2);
  expect(two.seen.map((r) => r.externalId)).toEqual(['1', '2', '2', '3']);
});

test("only a title's kind and id are kept", () => {
  const next = nextRound({ round: 0, seen: [] }, [{ ...ref('1'), name: 'Severance' } as never]);
  expect(next.seen).toEqual([ref('1')]);
});

test("today's date is the device's own, as YYYY-MM-DD", () => {
  const { localDay } = jest.requireActual('../watchApi') as typeof import('../watchApi');
  expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
});

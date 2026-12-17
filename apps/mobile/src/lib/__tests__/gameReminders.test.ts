import { canRemind, leadsLeft, reminderGame } from '../gameReminders';

const now = Date.parse('2026-12-20T19:00:00Z');

describe('game reminders', () => {
  it('only offers a reminder before the game starts', () => {
    expect(canRemind({ status: 'scheduled', startsAt: '2026-12-20T20:00:00Z' }, now)).toBe(true);
    expect(canRemind({ status: 'live', startsAt: '2026-12-20T18:00:00Z' }, now)).toBe(false);
    expect(canRemind({ status: 'scheduled', startsAt: '2026-12-20T18:59:00Z' }, now)).toBe(false);
    expect(canRemind({ status: 'final', startsAt: '2026-12-20T20:00:00Z' }, now)).toBe(false);
  });

  it('drops lead times that have already passed', () => {
    expect(leadsLeft('2026-12-20T21:00:00Z', now).map((l) => l.minutes)).toEqual([15, 60, 0]);
    expect(leadsLeft('2026-12-20T19:30:00Z', now).map((l) => l.minutes)).toEqual([15, 0]);
    expect(leadsLeft('2026-12-20T19:10:00Z', now).map((l) => l.minutes)).toEqual([0]);
  });

  it('keeps only what the game page needs', () => {
    const g = reminderGame({ externalId: '1', homeTeamName: 'A', awayTeamName: 'B', startsAt: 'x', status: 'scheduled', broadcasts: ['ESPN'] });
    expect(g).toMatchObject({ externalId: '1', status: 'scheduled', broadcasts: ['ESPN'] });
  });
});

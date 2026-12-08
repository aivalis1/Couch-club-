import { timeAgo } from '../friendsApi';

describe('timeAgo', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  it('reads like a feed', () => {
    expect(timeAgo('2026-12-08T11:59:40Z', now)).toBe('now');
    expect(timeAgo('2026-12-08T11:45:00Z', now)).toBe('15m');
    expect(timeAgo('2026-12-08T09:00:00Z', now)).toBe('3h');
    expect(timeAgo('2026-12-06T12:00:00Z', now)).toBe('2d');
    expect(timeAgo('2026-11-01T12:00:00Z', now)).toMatch(/Nov/);
  });
});

import { kickoffLabel, scoreLine } from '../sportsApi';

describe('sports labels', () => {
  const now = new Date(2026, 11, 8, 12, 0);
  it('says today, tonight and tomorrow', () => {
    expect(kickoffLabel(new Date(2026, 11, 8, 20, 0).toISOString(), now)).toMatch(/^Tonight/);
    expect(kickoffLabel(new Date(2026, 11, 8, 13, 0).toISOString(), now)).toMatch(/^Today/);
    expect(kickoffLabel(new Date(2026, 11, 9, 15, 0).toISOString(), now)).toMatch(/^Tomorrow/);
    expect(kickoffLabel(new Date(2026, 11, 12, 15, 0).toISOString(), now)).toMatch(/Dec/);
  });
  it('shows a score only once there is one', () => {
    expect(scoreLine({})).toBeUndefined();
    expect(scoreLine({ homeScore: 2, awayScore: 0 })).toBe('2 - 0');
  });
});

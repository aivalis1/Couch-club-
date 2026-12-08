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

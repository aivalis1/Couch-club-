import { NO_BETTING, SPORTSBOOKS, canBet, sportsbookById } from '../sportsbooks';

describe('betting apps', () => {
  it('offers Place a bet only before and during a game', () => {
    expect(canBet({ status: 'scheduled' })).toBe(true);
    expect(canBet({ status: 'live' })).toBe(true);
    expect(canBet({ status: 'final' })).toBe(false);
    expect(canBet({ status: 'postponed' })).toBe(false);
  });

  it('finds a linked app, and treats "none" and unknown ids as no app', () => {
    expect(sportsbookById('draftkings')?.name).toBe('DraftKings');
    expect(sportsbookById(NO_BETTING)).toBeNull();
    expect(sportsbookById('gone')).toBeNull();
    expect(sportsbookById(null)).toBeNull();
  });

  it('uses ids the database accepts and secure links', () => {
    for (const b of SPORTSBOOKS) {
      expect(b.id).toMatch(/^[a-z0-9-]{1,30}$/);
      expect(b.url).toMatch(/^https:\/\//);
    }
    expect(new Set(SPORTSBOOKS.map((b) => b.id)).size).toBe(SPORTSBOOKS.length);
  });
});

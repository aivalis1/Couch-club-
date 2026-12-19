import { gameSearchUrl, gameServices, leagueServices, serviceUrls } from '../sportsWatch';

describe('sportsWatch', () => {
  it('knows where leagues stream, from the names the sports data uses', () => {
    expect(leagueServices('English Premier League').map((s) => s.id)).toEqual(['peacock', 'usa']);
    expect(leagueServices('NBA').map((s) => s.id)).toContain('nbaleaguepass');
    expect(leagueServices('American Major League Soccer').map((s) => s.id)).toEqual(['apple']);
    expect(leagueServices('UEFA Champions League').map((s) => s.id)).toEqual(['paramount']);
    expect(leagueServices('Greek Super League')).toEqual([]);
    expect(leagueServices(undefined)).toEqual([]);
  });

  it('puts the services you have first', () => {
    const order = gameServices('NFL', ['prime', 'peacock']);
    expect(order.slice(0, 2).map((s) => [s.service.id, s.mine])).toEqual([
      ['peacock', true],
      ['prime', true],
    ]);
    expect(order[2].mine).toBe(false);
  });

  it('opens the app or site, searching for the home team where it can', () => {
    const espn = leagueServices('Spanish La Liga')[0];
    expect(serviceUrls(espn, 'Real Madrid')).toEqual(['sportscenter://', 'https://www.espn.com/watch/']);
    const peacock = leagueServices('English Premier League')[0];
    expect(serviceUrls(peacock, 'Arsenal')).toEqual(['https://www.peacocktv.com/search?q=Arsenal']);
    // Fubo's website is only its sign-up page, so its app opens first.
    const fubo = leagueServices('French Ligue 1').find((s) => s.id === 'fubo')!;
    expect(serviceUrls(fubo, 'PSG')).toEqual(['fubotv://', 'https://www.fubo.tv/']);
    const sling = leagueServices('French Ligue 1').find((s) => s.id === 'sling')!;
    expect(serviceUrls(sling, 'PSG')).toEqual(['slingtv://', 'sling://', 'https://www.sling.com/']);
    expect(gameSearchUrl('Arsenal', 'Chelsea')).toBe('https://www.google.com/search?q=where%20to%20watch%20Arsenal%20vs%20Chelsea%20live');
  });
});

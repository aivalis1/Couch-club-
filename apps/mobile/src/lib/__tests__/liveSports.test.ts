import { emptyRules, leaguesToFetch, LIVE_LEAGUES, parseRules, rankGames, rulesWhy, sameTeam, tierOf, type LiveGame, type LiveSportsRules } from '../liveSports';
import { broadcastServices, gameApps, gameServiceOptions } from '../sportsWatch';
import { toWatchRows } from '../watch';

const game = (id: string, over: Partial<LiveGame> = {}): LiveGame => ({
  externalId: id,
  leagueId: 'epl',
  leagueName: 'Premier League',
  sport: 'Soccer',
  homeTeamName: 'Coventry City',
  awayTeamName: 'Aston Villa',
  startsAt: '2026-12-13T16:30:00.000Z',
  status: 'live',
  broadcasts: ['USA Net'],
  ...over,
});

const rules = (over: Partial<LiveSportsRules> = {}): LiveSportsRules => ({ ...emptyRules(), ...over });

describe('live sports rows', () => {
  it('reads saved rules, and ignores ordinary rows and junk', () => {
    expect(parseRules(null)).toBeUndefined();
    expect(parseRules({ type: 'matched' })).toBeUndefined();
    const r = parseRules({ type: 'live-sports', sports: ['Soccer', 'Soccer', 3], leagues: ['nba'], teams: [{ id: '1', name: 'Olympiacos' }, { name: 'no id' }], onlyPicks: 'yes' });
    expect(r).toEqual({ type: 'live-sports', sports: ['Soccer'], leagues: ['nba'], teams: [{ id: '1', name: 'Olympiacos' }], onlyPicks: false });
  });

  it('turns a shelf with live rules into a live row', () => {
    const rows = toWatchRows([
      { id: 'c', name: 'Sports', position: 0, shelves: [{ id: 's', name: 'Live sports', position: 0, rules: { type: 'live-sports', sports: ['Basketball'] }, items: [] }] },
    ]);
    expect(rows[0].live?.sports).toEqual(['Basketball']);
  });

  it('matches team names across spellings', () => {
    expect(sameTeam('Olympiakos', 'Olympiacos')).toBe(true);
    expect(sameTeam('Manchester United', 'Manchester United FC')).toBe(true);
    expect(sameTeam('Arsenal', 'Aston Villa')).toBe(false);
    expect(sameTeam('Man', 'Manchester City')).toBe(false);
  });

  it('puts your teams first, then leagues in the order picked, then sports, then the rest; on now before soon', () => {
    const r = rules({ teams: [{ id: '9', name: 'Olympiacos' }], leagues: ['nba', 'epl'], sports: ['Ice Hockey'] });
    const live = [
      game('epl'),
      game('nhl', { leagueId: 'nhl', leagueName: 'NHL', sport: 'Ice Hockey', broadcasts: ['ESPN+'] }),
      game('mlb', { leagueId: 'mlb', leagueName: 'MLB', sport: 'Baseball', broadcasts: [] }),
      game('nba', { leagueId: 'nba', leagueName: 'NBA', sport: 'Basketball', broadcasts: ['Prime Video'] }),
      game('oly', { leagueId: 'greece', leagueName: 'Greek Super League', homeTeamName: 'Olympiacos', broadcasts: [] }),
    ];
    const soon = [game('soon-oly', { status: 'scheduled', homeTeamName: 'Olympiacos' })];
    const order = rankGames({ live, soon }, r, [], false);
    expect(order.map((g) => g.game.externalId)).toEqual(['oly', 'nba', 'epl', 'nhl', 'mlb', 'soon-oly']);
    expect(order.map((g) => g.tier)).toEqual(['team', 'league', 'league', 'sport', 'other', 'team']);
  });

  it('leaves out games that are not picks with Only my picks, and fetches only the leagues needed', () => {
    const r = rules({ sports: ['Basketball'], onlyPicks: true });
    expect(rankGames({ live: [game('epl')], soon: [] }, r, [], false)).toEqual([]);
    expect(leaguesToFetch(r)).toEqual(['nba', 'wnba', 'cbb', 'wcbb']);
    expect(leaguesToFetch(rules())).toHaveLength(LIVE_LEAGUES.length);
    expect(tierOf(game('x'), r)).toBe('other');
  });

  it('Your apps keeps only games on an app you have', () => {
    const live = [game('usa'), game('prime', { broadcasts: ['Prime Video'] })];
    expect(rankGames({ live, soon: [] }, rules(), ['prime'], true).map((g) => g.game.externalId)).toEqual(['prime']);
    expect(rankGames({ live, soon: [] }, rules(), ['prime'], false)).toHaveLength(2);
    // A picked league's game with no known app stays; an unpicked one goes.
    const greek = game('gr', { leagueId: 'greece', leagueName: 'Greek Super League', broadcasts: [] });
    expect(rankGames({ live: [greek], soon: [] }, rules({ leagues: ['greece'] }), ['prime'], true)).toHaveLength(1);
    expect(rankGames({ live: [greek], soon: [] }, rules(), ['prime'], true)).toHaveLength(0);
  });

  it('says what the row puts first', () => {
    expect(rulesWhy(rules())).toBe('Every game on right now');
    expect(rulesWhy(rules({ teams: [{ id: '1', name: 'Olympiacos' }], leagues: ['nba', 'epl'], sports: ['Soccer'] }))).toBe('Olympiacos, NBA, Premier League and 1 more first');
  });
});

describe('which apps have a game', () => {
  it('maps channel names to apps, live TV apps included', () => {
    expect(broadcastServices('Peacock')).toEqual(['peacock']);
    expect(broadcastServices('USA Net')).toEqual(expect.arrayContaining(['usa', 'youtubetv', 'fubo', 'sling']));
    expect(broadcastServices('ESPN+')).toEqual(['espn']);
    expect(broadcastServices('ABC')).toEqual(expect.arrayContaining(['espn', 'youtubetv']));
    expect(broadcastServices('ABC')).not.toContain('sling');
    expect(broadcastServices('Prime Video (Local)')).toEqual(['prime']);
    expect(broadcastServices('DAZN (YES)')).toEqual(['dazn']);
    expect(broadcastServices('TNT')).toEqual(expect.arrayContaining(['max', 'youtubetv', 'sling']));
    expect(broadcastServices('KSBI')).toEqual([]);
  });

  it('uses the league when the feed names no channel, and league packages for local-only games', () => {
    expect(gameApps({ broadcasts: [], leagueName: 'Premier League' }, ['peacock']).mine).toEqual(['peacock']);
    expect(gameApps({ broadcasts: ['KSBI', 'Thunder App'], leagueName: 'NBA' }, []).ids).toEqual(['nbaleaguepass']);
  });

  it('lists a game page with your apps first', () => {
    const options = gameServiceOptions({ broadcasts: ['USA Net'], leagueName: 'Premier League' }, ['youtubetv']);
    expect(options[0]).toEqual(expect.objectContaining({ mine: true }));
    expect(options[0].service.id).toBe('youtubetv');
  });
});

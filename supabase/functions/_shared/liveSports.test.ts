import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clearLiveCache, LIVE_LEAGUES, liveGames, parseLeagueIds, parseScoreboard } from './liveSports.ts';
import { parseSportsRequest } from './sports.ts';

const epl = LIVE_LEAGUES.find((l) => l.id === 'epl')!;
const now = Date.parse('2026-12-13T17:20:00Z');

const event = (id: string, state: string, date: string, extra: Record<string, unknown> = {}) => ({
  id,
  date,
  status: { type: { state, shortDetail: state === 'in' ? "54'" : '12/13 - 3:00 PM EST' } },
  competitions: [
    {
      competitors: [
        { homeAway: 'home', score: '0', team: { displayName: 'Coventry City', logo: 'https://a.espncdn.com/388.png' } },
        { homeAway: 'away', score: '3', team: { displayName: 'Aston Villa', logo: 'https://a.espncdn.com/362.png' } },
      ],
      broadcasts: [{ market: 'national', names: ['USA Net', 'Universo'] }],
      geoBroadcasts: [{ media: { shortName: 'USA Net' } }, { media: { shortName: 'Peacock' } }],
      ...extra,
    },
  ],
});

test('reads a live game with its score, clock and where it is on, once each', () => {
  const [g] = parseScoreboard({ events: [event('1', 'in', '2026-12-13T16:30Z')] }, epl);
  assert.equal(g.externalId, 'espn:1');
  assert.equal(g.status, 'live');
  assert.equal(g.homeTeamName, 'Coventry City');
  assert.equal(g.awayScore, 3);
  assert.equal(g.clock, "54'");
  assert.equal(g.leagueName, 'Premier League');
  assert.equal(g.sport, 'Soccer');
  assert.equal(g.startsAt, '2026-12-13T16:30:00.000Z');
  assert.deepEqual(g.broadcasts, ['USA Net', 'Universo', 'Peacock']);
});

test('leaves out finished games, games with no teams, and scores before kick-off', () => {
  const games = parseScoreboard(
    {
      events: [
        event('1', 'post', '2026-12-13T14:00Z'),
        { id: '2', date: '2026-12-13T18:00Z', status: { type: { state: 'pre' } }, competitions: [{}] },
        event('3', 'pre', '2026-12-13T20:00Z'),
      ],
    },
    epl,
  );
  assert.deepEqual(games.map((g) => g.externalId), ['espn:3']);
  assert.equal(games[0].homeScore, undefined);
  assert.equal(games[0].clock, undefined);
  assert.deepEqual(parseScoreboard(null, epl), []);
});

test('only known league ids are asked for; none means every league', () => {
  assert.deepEqual(parseLeagueIds(['nba', 'nba', 'nope', 7, '../x']), ['nba']);
  assert.equal(parseLeagueIds(undefined).length, LIVE_LEAGUES.length);
  assert.deepEqual(parseSportsRequest({ action: 'live', leagues: ['nfl'] }), { action: 'live', leagueIds: ['nfl'] });
});

test('splits games into on now and starting within three hours, and a league that fails is skipped', async () => {
  clearLiveCache();
  const calls: string[] = [];
  const fetchFn = async (url: string) => {
    calls.push(url);
    if (url.includes('basketball/nba')) return new Response('down', { status: 500 });
    return new Response(
      JSON.stringify({
        events: [event('1', 'in', '2026-12-13T16:30Z'), event('2', 'pre', '2026-12-13T19:00Z'), event('3', 'pre', '2026-12-14T19:00Z')],
      }),
    );
  };
  const out = await liveGames(fetchFn, ['epl', 'nba'], now);
  assert.deepEqual(out.live.map((g) => g.externalId), ['espn:1']);
  assert.deepEqual(out.soon.map((g) => g.externalId), ['espn:2']);
  assert.ok(calls.some((u) => u.endsWith('/soccer/eng.1/scoreboard')));
  // Within a minute the same league comes from memory.
  await liveGames(fetchFn, ['epl'], now + 30_000);
  assert.equal(calls.filter((u) => u.includes('eng.1')).length, 1);
});

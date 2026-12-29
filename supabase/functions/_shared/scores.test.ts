import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { clearScoreCache, gameScores, MAX_SCORES, parseBoard, parseScoreAsks } from './scores.ts';
import { parseSportsRequest } from './sports.ts';

const now = Date.parse('2026-12-29T04:00:00Z');
const event = (id: string, state: string, home: string, away: string, score: [string, string], extra: object = {}) => ({
  id,
  date: '2026-12-29T01:15Z',
  status: { type: { state, completed: state === 'post', shortDetail: state === 'in' ? '8:05 - 4th' : 'Final', ...extra } },
  competitions: [{ competitors: [{ homeAway: 'home', score: score[0], team: { displayName: home } }, { homeAway: 'away', score: score[1], team: { displayName: away } }] }],
});
const lions = { id: 'espn:1', leagueId: 'nfl', home: 'Detroit Lions', away: 'New York Giants', startsAt: '2026-12-29T01:15:00.000Z' };

/** Answers each address with the first body whose key it contains, and keeps what was asked. */
const server = (bodies: Record<string, unknown>) => {
  const calls: string[] = [];
  const fetchFn = async (url: string) => {
    calls.push(url);
    const key = Object.keys(bodies).find((k) => url.includes(k));
    return key ? new Response(JSON.stringify(bodies[key])) : new Response('down', { status: 500 });
  };
  return { fetchFn, calls };
};

beforeEach(clearScoreCache);

test('a game on now has its score and clock, from the board of the day it started', async () => {
  const { fetchFn, calls } = server({ 'football/nfl': { events: [event('1', 'in', 'Detroit Lions', 'New York Giants', ['14', '10'])] } });
  assert.deepEqual(await gameScores(fetchFn, '123', [lions], now), [{ id: 'espn:1', status: 'live', homeScore: 14, awayScore: 10, clock: '8:05 - 4th' }]);
  assert.match(calls[0], /dates=20261228/);
});

test('a finished game has its final score, and is not asked for again', async () => {
  const { fetchFn, calls } = server({ 'football/nfl': { events: [event('1', 'post', 'Detroit Lions', 'New York Giants', ['21', '10'])] } });
  const [s] = await gameScores(fetchFn, '123', [lions], now);
  assert.equal(s.status, 'final');
  assert.equal(s.homeScore, 21);
  await gameScores(fetchFn, '123', [lions], now + 60 * 60 * 1000);
  assert.equal(calls.length, 1);
});

test('a game on now is asked for again after half a minute, once for everyone', async () => {
  const { fetchFn, calls } = server({ 'football/nfl': { events: [event('1', 'in', 'Detroit Lions', 'New York Giants', ['14', '10'])] } });
  await Promise.all([gameScores(fetchFn, '123', [lions], now), gameScores(fetchFn, '123', [lions], now)]);
  assert.equal(calls.length, 1);
  await gameScores(fetchFn, '123', [lions], now + 31_000);
  assert.equal(calls.length, 2);
});

test('a game that was called off is not a result', () => {
  const [g] = parseBoard({ events: [event('1', 'post', 'A', 'B', ['0', '0'], { completed: false })] });
  assert.equal(g.status, 'postponed');
  assert.equal(g.homeScore, undefined);
});

test('a game from a team page is found on ESPN by its teams', async () => {
  const ask = { id: '2508851', leagueId: '4331', home: 'RB Leipzig', away: 'Borussia Dortmund', startsAt: '2026-12-29T01:15:00.000Z' };
  const { fetchFn } = server({ 'soccer/ger.1': { events: [event('8', 'post', 'Bayern Munich', 'RB Leipzig', ['4', '0']), event('9', 'post', 'RB Leipzig', 'Borussia Dortmund', ['2', '2'])] } });
  assert.deepEqual(await gameScores(fetchFn, '123', [ask], now), [{ id: '2508851', status: 'final', homeScore: 2, awayScore: 2, clock: undefined }]);
});

test('other leagues come from TheSportsDB, but only the very game asked for', async () => {
  const ask = { id: '55', leagueId: '4339', home: 'Galatasaray', away: 'Fenerbahce', startsAt: '2026-12-28T17:00:00.000Z' };
  const body = (idEvent: string) => ({ events: [{ idEvent, strHomeTeam: 'Galatasaray', strAwayTeam: 'Fenerbahce', strTimestamp: '2026-12-28T17:00:00', strStatus: 'FT', intHomeScore: '1', intAwayScore: '0' }] });
  assert.deepEqual(await gameScores(server({ 'lookupevent.php?id=55': body('55') }).fetchFn, '123', [ask], now), [{ id: '55', status: 'final', homeScore: 1, awayScore: 0 }]);
  clearScoreCache();
  assert.deepEqual(await gameScores(server({ lookupevent: body('56') }).fetchFn, '123', [ask], now), []);
});

test('a feed that is down leaves its games out, keeps the others, and is tried again', async () => {
  const suns = { ...lions, id: 'espn:2', leagueId: 'nba', home: 'Phoenix Suns', away: 'Denver Nuggets' };
  const { fetchFn, calls } = server({ 'basketball/nba': { events: [event('2', 'in', 'Phoenix Suns', 'Denver Nuggets', ['96', '89'])] } });
  assert.deepEqual((await gameScores(fetchFn, '123', [lions, suns], now)).map((s) => s.id), ['espn:2']);
  await gameScores(fetchFn, '123', [lions], now + 1000);
  assert.equal(calls.filter((u) => u.includes('nfl')).length, 2);
});

test('requests are checked: bad ids, missing teams and too many games are dropped', () => {
  assert.deepEqual(parseScoreAsks([lions, lions, { ...lions, id: '../x' }, { ...lions, id: '7', home: '' }, null, { ...lions, id: '8', startsAt: 'soon' }]), [lions]);
  assert.equal(parseScoreAsks(Array.from({ length: 100 }, (_, i) => ({ ...lions, id: String(i) }))).length, MAX_SCORES);
  assert.equal(parseSportsRequest({ action: 'scores', games: [] }), undefined);
  assert.equal(parseSportsRequest({ action: 'scores', games: [lions] })?.action, 'scores');
});

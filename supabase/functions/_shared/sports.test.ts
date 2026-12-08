import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ProviderFixture, TeamDirectory } from './providers/types.ts';
import { isOnNow, myGames, parseSportsRequest, teamSchedule } from './sports.ts';

const now = Date.parse('2026-12-08T20:00:00Z');
const game = (id: string, startsAt: string, status: ProviderFixture['status'] = 'scheduled'): ProviderFixture => ({
  provider: 'thesportsdb', externalId: id, leagueId: '4336', homeTeamName: 'Olympiacos', awayTeamName: 'AEK', startsAt, status,
});

function dir(next: Record<string, ProviderFixture[]>, last: Record<string, ProviderFixture[]> = {}): TeamDirectory {
  return {
    searchTeams: async () => [],
    teamsInLeague: async () => [],
    nextFixtures: async (id) => next[id] ?? [],
    lastFixtures: async (id) => {
      if (id === 'boom') throw new Error('down');
      return last[id] ?? [];
    },
  };
}

test('a game is on from kick-off for up to three hours, or while marked live (but not days later)', () => {
  assert.ok(isOnNow(game('1', '2026-12-08T19:00:00Z'), now));
  assert.ok(!isOnNow(game('1', '2026-12-08T16:00:00Z'), now));
  assert.ok(!isOnNow(game('1', '2026-12-08T21:00:00Z'), now));
  assert.ok(isOnNow(game('1', '2026-12-08T16:00:00Z', 'live'), now));
  assert.ok(!isOnNow(game('1', '2026-12-05T18:00:00Z', 'live'), now));
  assert.ok(!isOnNow(game('1', '2026-12-08T19:00:00Z', 'postponed'), now));
  assert.ok(!isOnNow(game('1', '2026-12-08T19:30:00Z', 'final'), now));
});

test('team schedule splits on now, next and past', async () => {
  const s = await teamSchedule(
    dir(
      { '1': [game('n2', '2026-12-20T18:00:00Z'), game('n1', '2026-12-12T18:00:00Z'), game('on', '2026-12-08T19:00:00Z')] },
      { '1': [game('p1', '2026-12-01T18:00:00Z', 'final'), game('p2', '2026-12-05T18:00:00Z', 'final')] },
    ),
    '1',
    now,
  );
  assert.deepEqual(s.live.map((f) => f.externalId), ['on']);
  assert.deepEqual(s.next.map((f) => f.externalId), ['n1', 'n2']);
  assert.deepEqual(s.past.map((f) => f.externalId), ['p2', 'p1']);
});

test('my games merges teams, drops duplicates, keeps two weeks, survives a failing feed', async () => {
  const shared = game('derby', '2026-12-10T18:00:00Z');
  const g = await myGames(
    dir({ a: [shared, game('far', '2027-02-01T18:00:00Z')], b: [shared], boom: [game('x', '2026-12-09T18:00:00Z')] }),
    ['a', 'b', 'boom'],
    now,
  );
  assert.deepEqual(g.next.map((f) => f.externalId), ['x', 'derby']);
  assert.deepEqual(g.live, []);
});

test('sports requests are validated', () => {
  assert.deepEqual(parseSportsRequest({ action: 'search', q: ' Olympiacos ' }), { action: 'search', q: 'Olympiacos' });
  assert.equal(parseSportsRequest({ action: 'search', q: 'o' }), undefined);
  assert.equal(parseSportsRequest({ action: 'schedule', teamId: '../1' }), undefined);
  assert.deepEqual(parseSportsRequest({ action: 'games', teamIds: ['1', '1', 'x', 2] }), { action: 'games', teamIds: ['1'] });
  assert.equal(parseSportsRequest({ action: 'nope' }), undefined);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gamePath, matchup, reminderEmail, reminderPushes, startsIn, type DueReminder } from './gameReminders.ts';

const now = Date.parse('2026-12-20T19:45:00Z');
const due: DueReminder = {
  user_id: 'u',
  game: { externalId: '401', homeTeamName: 'Olympiacos', awayTeamName: 'PAOK', leagueName: 'Super League', startsAt: '2026-12-20T20:00:00Z' },
  starts_at: '2026-12-20T20:00:00Z',
  minutes_before: 15,
  tokens: ['ExponentPushToken[a]', 'ExponentPushToken[b]'],
};

test('says how long is left', () => {
  assert.equal(startsIn('2026-12-20T20:00:00Z', now), 'starts in 15 minutes');
  assert.equal(startsIn('2026-12-20T20:45:00Z', now), 'starts in an hour');
  assert.equal(startsIn('2026-12-20T19:45:30Z', now), 'is starting now');
  assert.equal(startsIn('2026-12-20T19:40:00Z', now), 'is starting now');
});

test('one push per phone, opening the game page', () => {
  const pushes = reminderPushes(due, now);
  assert.equal(pushes.length, 2);
  assert.equal(pushes[0].title, 'Olympiacos v PAOK starts in 15 minutes');
  assert.equal(pushes[0].body, 'Super League · Tap for where to watch');
  assert.equal('badge' in pushes[0], false);
  const g = new URLSearchParams(pushes[0].data.url.split('?')[1]).get('g')!;
  assert.equal(JSON.parse(g).externalId, '401');
  assert.equal(pushes[0].data.url, gamePath(due.game));
});

test('email links to the website and escapes names', () => {
  const e = reminderEmail({ ...due, game: { ...due.game, homeTeamName: '<b>X</b>' } }, now);
  assert.equal(e.subject, '<b>X</b> v PAOK starts in 15 minutes');
  assert.equal(e.html.includes('<b>X</b>'), false);
  assert.equal(e.html.includes('https://couchclubtv.com/game?g='), true);
  assert.equal(matchup({}), 'Your game');
});

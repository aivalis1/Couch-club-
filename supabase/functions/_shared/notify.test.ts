import assert from 'node:assert/strict';
import { test } from 'node:test';

import { friendEmail, groupEmail, isFresh, parseNotifyRequest } from './notify.ts';

const id = '8cea5809-ee00-42d1-bca2-4903c7c36d71';

test('reads only well-formed requests', () => {
  assert.deepEqual(parseNotifyRequest({ kind: 'friend', userId: id }), { kind: 'friend', userId: id });
  assert.deepEqual(parseNotifyRequest({ kind: 'group', groupId: id, userId: id }), { kind: 'group', groupId: id, userId: id });
  assert.equal(parseNotifyRequest({ kind: 'group', groupId: 'x', userId: id }), null);
  assert.equal(parseNotifyRequest(null), null);
});

test('escapes names in the email body', () => {
  const e = groupEmail('<b>Steve</b>', 'Movie "night"', id);
  assert.equal(e.html.includes('<b>Steve</b>'), false);
  assert.equal(e.html.includes(`/group/${id}`), true);
  assert.equal(friendEmail('Jen').subject, 'Jen wants to be friends on Couch Club');
});

test('only fresh actions count', () => {
  const now = Date.parse('2026-12-08T22:00:00Z');
  assert.equal(isFresh('2026-12-08T21:58:00Z', now), true);
  assert.equal(isFresh('2026-12-08T21:50:00Z', now), false);
  assert.equal(isFresh(null, now), false);
});

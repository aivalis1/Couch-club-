import assert from 'node:assert/strict';
import { test } from 'node:test';

import { friendEmail, groupEmail, isFresh, messageEmail, parseNotifyRequest } from './notify.ts';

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

test('message emails name the show and escape the text', () => {
  assert.deepEqual(parseNotifyRequest({ kind: 'message', messageId: id }), { kind: 'message', messageId: id });
  assert.equal(parseNotifyRequest({ kind: 'message', messageId: 'nope' }), null);
  const e = messageEmail('Jen', id, 'Severance', '<script>x</script> watch it');
  assert.equal(e.subject, 'Jen sent you Severance');
  assert.equal(e.html.includes('<script>'), false);
  assert.equal(e.html.includes(`/chat/${id}`), true);
  assert.equal(messageEmail('Jen', id, null, 'hi').subject, 'Jen sent you a message');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { commentEmail, friendEmail, groupEmail, groupMessageEmail, isFresh, messageEmail, parseNotifyRequest, wantsEmail } from './notify.ts';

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

test('a pile of unread messages says how many', () => {
  const e = messageEmail('Jen', id, null, 'last one', 3);
  assert.equal(e.subject, '3 new messages from Jen');
  assert.equal(e.html.includes('3 new messages'), true);
  assert.equal(e.html.includes('/notifications'), true);
});

test('emails are on unless turned off', () => {
  assert.equal(wantsEmail(null, 'messages'), true);
  assert.equal(wantsEmail({ email_groups: false }, 'messages'), true);
  assert.equal(wantsEmail({ email_groups: false }, 'groups'), false);
  assert.equal(wantsEmail({ email_friend_requests: true }, 'friend_requests'), true);
});

test('group chat emails name the group and escape the text', () => {
  const one = groupMessageEmail('Movie <night>', id, 'Jen', null, '<i>hi</i>');
  assert.equal(one.subject, 'Jen wrote in "Movie <night>"');
  assert.equal(one.html.includes('<i>hi</i>'), false);
  assert.equal(one.html.includes('Movie &lt;night&gt;'), true);
  assert.equal(one.html.includes(`/group/${id}`), true);
  assert.equal(groupMessageEmail('Sunday', id, 'Jen', 'The Bear', null, 3).subject, '3 new messages in "Sunday"');
});

test('comment emails name the post and escape the comment', () => {
  const one = commentEmail('Jen', id, 'The Bear', '<b>so good</b>');
  assert.equal(one.subject, 'Jen commented on your The Bear post');
  assert.equal(one.html.includes('<b>so good</b>'), false);
  assert.equal(one.html.includes(`/post?id=${id}`), true);
  assert.equal(commentEmail('Jen', id, null, 'hi', 3).subject, '3 new comments on your post');
});

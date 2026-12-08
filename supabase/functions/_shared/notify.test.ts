import { assertEquals } from 'jsr:@std/assert';
import { friendEmail, groupEmail, isFresh, parseNotifyRequest } from './notify.ts';

const id = '8cea5809-ee00-42d1-bca2-4903c7c36d71';

Deno.test('reads only well-formed requests', () => {
  assertEquals(parseNotifyRequest({ kind: 'friend', userId: id }), { kind: 'friend', userId: id });
  assertEquals(parseNotifyRequest({ kind: 'group', groupId: id, userId: id }), { kind: 'group', groupId: id, userId: id });
  assertEquals(parseNotifyRequest({ kind: 'group', groupId: 'x', userId: id }), null);
  assertEquals(parseNotifyRequest(null), null);
});

Deno.test('escapes names in the email body', () => {
  const e = groupEmail('<b>Steve</b>', 'Movie "night"', id);
  assertEquals(e.html.includes('<b>Steve</b>'), false);
  assertEquals(e.html.includes(`/group/${id}`), true);
  assertEquals(friendEmail('Jen').subject, 'Jen wants to be friends on Couch Club');
});

Deno.test('only fresh actions count', () => {
  const now = Date.parse('2026-12-08T22:00:00Z');
  assertEquals(isFresh('2026-12-08T21:58:00Z', now), true);
  assertEquals(isFresh('2026-12-08T21:50:00Z', now), false);
  assertEquals(isFresh(null, now), false);
});

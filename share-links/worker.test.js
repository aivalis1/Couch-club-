import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import worker from './worker.js';

let asked;
let reply;
const kept = new Map();
const open = (path) => worker.fetch(new Request(`https://share.couchclubtv.com${path}`), {}, { waitUntil() {} });

beforeEach(() => {
  asked = [];
  kept.clear();
  reply = () => new Response('<p>page</p>', { headers: { 'Content-Type': 'text/plain' } });
  globalThis.fetch = async (u) => (asked.push(new URL(u)), reply());
  globalThis.caches = { default: { match: async (k) => kept.get(k.url)?.clone(), put: async (k, v) => void kept.set(k.url, v) } };
});

test('a shared link comes back as a web page, and is kept', async () => {
  const res = await open('/show/81723/the-gilded-age');
  assert.match(res.headers.get('content-type'), /^text\/html/);
  assert.equal(asked[0].searchParams.get('page'), '/show/81723/the-gilded-age');
  await open('/show/81723/the-gilded-age');
  assert.equal(asked.length, 1);
});

test('its picture is a JPEG', async () => {
  const res = await open(`/card.jpg?of=${encodeURIComponent('/game?home=A&away=B')}`);
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.equal(asked[0].searchParams.get('card'), '/game?home=A&away=B');
});

test('when the preview is down people still reach the show, and nothing is kept', async () => {
  reply = () => new Response('no', { status: 502 });
  assert.equal((await open('/show/81723/x')).headers.get('location'), 'https://couchclubtv.com/title?kind=show&id=81723');
  assert.equal((await open('/card.jpg?of=/show/1')).headers.get('location'), 'https://couchclubtv.com/og-image.png');
  assert.equal(kept.size, 0);
});

test('anything else goes to Couch Club without asking the function', async () => {
  assert.equal((await open('/wp-login.php')).headers.get('location'), 'https://couchclubtv.com/');
  assert.equal(asked.length, 0);
});

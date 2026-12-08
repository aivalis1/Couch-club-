import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanCode, makeCode, parseTvLinkRequest, sha256Hex } from './tvlink.ts';

test('codes are 8 easy-to-read characters', () => {
  const code = makeCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 255]));
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.throws(() => makeCode(new Uint8Array(4)));
});

test('typed codes are cleaned up', () => {
  assert.equal(cleanCode(' k7q4-mdx2 '), 'K7Q4MDX2');
  assert.equal(cleanCode('short'), undefined);
  assert.equal(cleanCode(42), undefined);
});

test('tv-link requests are validated', async () => {
  const secret = await sha256Hex('x');
  assert.deepEqual(parseTvLinkRequest({ action: 'start' }), { action: 'start' });
  assert.deepEqual(parseTvLinkRequest({ action: 'approve', code: 'k7q4mdx2' }), { action: 'approve', code: 'K7Q4MDX2' });
  assert.deepEqual(parseTvLinkRequest({ action: 'poll', code: 'K7Q4MDX2', secret }), { action: 'poll', code: 'K7Q4MDX2', secret });
  assert.equal(parseTvLinkRequest({ action: 'poll', code: 'K7Q4MDX2', secret: 'nope' }), undefined);
  assert.equal(parseTvLinkRequest({ action: 'approve' }), undefined);
});

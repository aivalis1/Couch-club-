import assert from 'node:assert/strict';
import { test } from 'node:test';

import { badgeUrl, destination, parseShared, sharedPage, sharedWords } from './shareLinks.ts';

test('a show link opens that show on Couch Club, with its own words and picture', () => {
  const link = '/show/81723/the-gilded-age?fbclid=abc';
  const shared = parseShared(link)!;
  assert.deepEqual(shared, { kind: 'show', id: '81723' });
  const title = { name: 'The Gilded Age', year: 2022, overview: 'New York, 1882.' };
  assert.equal(destination(shared, title), 'https://couchclubtv.com/title?kind=show&id=81723&name=The+Gilded+Age&year=2022');
  const page = sharedPage(link, shared, title);
  assert.match(page, /og:title" content="The Gilded Age \(2022\) on Couch Club"/);
  assert.match(page, /og:url" content="https:\/\/share\.couchclubtv\.com\/show\/81723\/the-gilded-age"/);
  assert.match(page, /og:image" content="https:\/\/share\.couchclubtv\.com\/card\.jpg\?of=%2Fshow%2F81723%2Fthe-gilded-age"/);
});

test('the page never lets a name or link write HTML', () => {
  const page = sharedPage('/show/1/"><script>x', { kind: 'show', id: '1' }, { name: '"><script>alert(1)</script>', overview: '<b>' });
  assert.equal(page.match(/<script>/g)?.length, 1);
  assert.ok(!page.includes('<b>'));
});

test('a name with * still survives sign-in on the site', () => {
  assert.match(destination({ kind: 'show', id: '918' }, { name: 'M*A*S*H' }), /name=M%2AA%2AS%2AH$/);
});

test('games show the final score, and teams their league', () => {
  const game = parseShared('/game?home=Brighton+%26+Hove+Albion&away=D.C.+United&score=2-1&league=Friendly&hb=e/soccer/500/331&ab=s/abc1')!;
  assert.deepEqual(game, { kind: 'game', home: 'Brighton & Hove Albion', away: 'D.C. United', score: '2 - 1', league: 'Friendly', homeBadge: 'https://a.espncdn.com/i/teamlogos/soccer/500/331.png', awayBadge: 'https://r2.thesportsdb.com/images/media/team/badge/abc1.png' });
  assert.equal(sharedWords(game).headline, 'Full time: Brighton & Hove Albion 2 - 1 D.C. United');
  assert.equal(destination(game), 'https://couchclubtv.com/');
  assert.equal(parseShared('/team?name=Ολυμπιακός')?.kind, 'team');
});

test('made-up links are turned away', () => {
  for (const bad of ['/', '/show/abc', '/book/1', '/game?home=A', '/team?name=Go+to+evil.com', `/team?name=${'a'.repeat(60)}`, '/team?name=%3Cb%3E']) assert.equal(parseShared(bad), null, bad);
  for (const bad of ['https://evil.com/x.png', 'e/../../x', 's/a/b', 'e//x']) assert.equal(badgeUrl(bad), undefined, bad);
});

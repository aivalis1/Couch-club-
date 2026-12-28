import { firstAskSocials, shouldAskSocials } from '../askSocials';
import { outsideGame, outsideTitle } from '../shareOut';
import { linkPictures } from '../storyPicture';

const game = { homeTeamName: 'Giants', awayTeamName: 'Browns', homeScore: 21, awayScore: 13, startsAt: '2026-12-27T18:00:00Z', leagueName: 'NFL', homeBadge: 'https://x.test/g.png' };

test('a show is drawn with its poster, a finished game with its score', () => {
  expect(outsideTitle({ kind: 'movie', externalId: '1', name: 'Heat', year: 1995, posterPath: '/heat.jpg' }).picture).toEqual({ kind: 'title', name: 'Heat', meta: '1995 · Film', poster: 'https://image.tmdb.org/t/p/w500/heat.jpg' });
  const over = outsideGame({ ...game, status: 'final' }).picture;
  expect(over).toMatchObject({ middle: '21 - 13', when: 'Full time' });
});

test('a game that is on shows no score, since it goes out of date', () => {
  expect(outsideGame({ ...game, status: 'live' }, Date.parse('2026-12-27T19:00:00Z')).picture).toMatchObject({ middle: 'v', when: 'On now' });
});

test("a link's pictures are asked for by its path, whole", () => {
  const { url } = outsideGame({ ...game, status: 'final' });
  const { tall, wide } = linkPictures(url);
  expect('https://share.couchclubtv.com' + new URL(tall).searchParams.get('card')).toBe(url);
  expect(new URL(tall).searchParams.get('shape')).toBe('tall');
  expect('https://share.couchclubtv.com' + new URL(wide).searchParams.get('of')).toBe(url);
});

test('linking social media is offered just after signing in, once, and only without any', async () => {
  const now = Date.parse('2026-12-28T12:00:00Z');
  const fresh = { hasName: true, socials: {}, lastSignInAt: '2026-12-28T11:59:00Z', now };
  expect(shouldAskSocials(fresh)).toBe(true);
  expect(shouldAskSocials({ ...fresh, hasName: false })).toBe(false);
  expect(shouldAskSocials({ ...fresh, socials: { x: 'steve' } })).toBe(false);
  expect(shouldAskSocials({ ...fresh, lastSignInAt: '2026-12-20T11:59:00Z' })).toBe(false);
  expect(await firstAskSocials('u1')).toBe(true);
  expect(await firstAskSocials('u1')).toBe(false);
});

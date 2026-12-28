import { outsideGame, outsideTitle, socialShareLink, titleLink } from '../shareOut';

const gilded = { kind: 'show' as const, externalId: '81723', name: 'The Gilded Age', year: 2022 };
const item = outsideTitle(gilded);
const game = { homeTeamName: 'Giants', awayTeamName: 'Browns', startsAt: '2026-12-27T18:00:00Z', leagueName: 'NFL' };
const during = Date.parse('2026-12-27T19:00:00Z');

test('X and Threads get the words and the link', () => {
  for (const to of ['x', 'threads'] as const) {
    const q = new URL(socialShareLink(to, item, 'So good')).searchParams;
    expect(q.get('text')).toBe('So good\n\nThe Gilded Age (2022) is worth a watch.');
    expect(q.get('url')).toBe(titleLink(gilded));
  }
});

test('WhatsApp gets one message with the link in it, and Facebook the link', () => {
  expect(new URL(socialShareLink('whatsapp', item)).searchParams.get('text')).toContain(titleLink(gilded));
  expect(new URL(socialShareLink('facebook', item)).searchParams.get('u')).toBe(titleLink(gilded));
});

test('a long note is cut to fit X, without breaking an emoji', () => {
  const text = new URL(socialShareLink('x', item, '🎬'.repeat(400))).searchParams.get('text')!;
  expect(Array.from(text).length).toBeLessThanOrEqual(250);
  expect(text).toMatch(/…\n\nThe Gilded Age \(2022\) is worth a watch\.$/);
});

test('a game says its score once it is over, and is only on now while it is', () => {
  expect(outsideGame({ ...game, status: 'final', homeScore: 21, awayScore: 13 }).text).toBe('Full time: Giants 21 - 13 Browns (NFL).');
  expect(outsideGame({ ...game, status: 'live' }, during).text).toBe('Giants v Browns (NFL) is on now.');
  expect(outsideGame({ ...game, status: 'live' }, during + 86400000).text).toBe('Giants v Browns (NFL).');
});

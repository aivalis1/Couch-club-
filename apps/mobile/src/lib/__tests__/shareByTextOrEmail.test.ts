import { APP_STORE_URL, appTitleLink, emailLink, outsideText, outsideTitle, smsLink, titleLink } from '../shareOut';

const gilded = { kind: 'show' as const, externalId: '81723', name: 'The Gilded Age', year: 2022 };

test('a text opens Messages with the title and its Couch Club link', () => {
  const url = smsLink(outsideTitle(gilded));
  expect(url.startsWith('sms:?&body=')).toBe(true);
  const body = decodeURIComponent(url.slice('sms:?&body='.length));
  expect(body).toContain('The Gilded Age (2022)');
  expect(body).toContain(titleLink(gilded));
});

test('your note goes first', () => {
  expect(outsideText(outsideTitle(gilded), '  You will love this  ')).toMatch(/^You will love this\n\nThe Gilded Age/);
  expect(outsideText(outsideTitle(gilded), '   ')).toMatch(/^The Gilded Age/);
});

test('an email has a subject, the link and where to get the app', () => {
  const url = new URL(emailLink(outsideTitle(gilded), 'Watch it!'));
  expect(url.protocol).toBe('mailto:');
  const q = new URLSearchParams(url.search);
  expect(q.get('subject')).toBe('Watch The Gilded Age (2022)');
  expect(q.get('body')).toContain('Watch it!');
  expect(q.get('body')).toContain(titleLink(gilded));
  expect(q.get('body')).toContain(APP_STORE_URL);
});

test('the app link opens the same title page in Couch Club', () => {
  expect(appTitleLink('/title?kind=show&id=81723')).toBe('couchclub://title?kind=show&id=81723');
});

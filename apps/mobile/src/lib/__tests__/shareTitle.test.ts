import { titleLink, titleShareText } from '../shareOut';
import { shareablePath } from '../returnTo';

const gilded = { kind: 'show' as const, externalId: '81723', name: 'The Gilded Age', year: 2022 };

test('a shared title links to its Couch Club page, not themoviedb.org', () => {
  expect(titleLink(gilded)).toBe('https://couchclubtv.com/title?kind=show&id=81723&name=The+Gilded+Age&year=2022');
  const text = titleShareText(gilded);
  expect(text).toBe(`The Gilded Age (2022) is worth a watch. See it on Couch Club: ${titleLink(gilded)}`);
  expect(text).not.toContain('themoviedb');
});

test('films keep their kind in the link', () => {
  expect(titleLink({ kind: 'movie', externalId: '603' })).toBe('https://couchclubtv.com/title?kind=movie&id=603');
});

test('only shared title pages on this site are remembered for after sign-in', () => {
  expect(shareablePath(new URL(titleLink(gilded)).pathname + new URL(titleLink(gilded)).search)).toBe('/title?kind=show&id=81723&name=The+Gilded+Age&year=2022');
  expect(shareablePath('/title?kind=show&id=1')).toBe('/title?kind=show&id=1');
  expect(shareablePath('//evil.example/title?x=1')).toBeNull();
  expect(shareablePath('/messages')).toBeNull();
  expect(shareablePath('/title?next=<script>')).toBeNull();
});

test("a TV's sign-in QR code survives signing in on the website", () => {
  expect(shareablePath('/link-tv?code=K7Q4MDX2')).toBe('/link-tv?code=K7Q4MDX2');
  expect(shareablePath('/link-tv?code=K7Q4MDX2&next=//evil.example')).toBeNull();
  expect(shareablePath('/link-tv')).toBeNull();
});

import { outsideGame, outsideTeam, outsideText, outsideTitle, titleLink } from '../shareOut';
import { shareablePath } from '../returnTo';

const gilded = { kind: 'show' as const, externalId: '81723', name: 'The Gilded Age', year: 2022 };

test('a shared title links to its Couch Club page, not themoviedb.org', () => {
  expect(titleLink(gilded)).toBe('https://share.couchclubtv.com/show/81723/the-gilded-age');
  const text = outsideText(outsideTitle(gilded));
  expect(text).toBe(`The Gilded Age (2022) is worth a watch. See it on Couch Club: ${titleLink(gilded)}`);
  expect(text).not.toContain('themoviedb');
});

test('films keep their kind in the link', () => {
  expect(titleLink({ kind: 'movie', externalId: '603' })).toBe('https://share.couchclubtv.com/movie/603');
  expect(titleLink({ kind: 'movie', externalId: '194', name: "Amélie's   M*A*S*H!" })).toBe('https://share.couchclubtv.com/movie/194/amelies-m-a-s-h');
  expect(titleLink({ kind: 'show', externalId: '5', name: 'Σέρρες' })).toBe('https://share.couchclubtv.com/show/5');
});

test('only shared title pages on this site are remembered for after sign-in', () => {
  expect(shareablePath('/title?kind=show&id=81723&name=The+Gilded+Age&year=2022')).toBe('/title?kind=show&id=81723&name=The+Gilded+Age&year=2022');
  expect(shareablePath('/title?kind=show&id=1')).toBe('/title?kind=show&id=1');
  expect(shareablePath('//evil.example/title?x=1')).toBeNull();
  expect(shareablePath('/messages')).toBeNull();
  expect(shareablePath('/title?next=<script>')).toBeNull();
});

test('games and teams link to their own preview, with badges only from where badges come from', () => {
  const game = { homeTeamName: 'New York Giants', awayTeamName: 'Cleveland Browns', homeScore: 21, awayScore: 13, status: 'final' as const, startsAt: '2026-12-27T18:00:00Z', leagueName: 'NFL', homeBadge: 'https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/nyg.png', awayBadge: 'https://elsewhere.example/cle.png' };
  expect(outsideGame(game).url).toBe('https://share.couchclubtv.com/game?home=New+York+Giants&away=Cleveland+Browns&score=21-13&league=NFL&hb=e%2Fnfl%2F500%2Fscoreboard%2Fnyg');
  expect(outsideGame({ ...game, status: 'live' }).url).not.toContain('score=');
  expect(outsideTeam({ name: 'Arsenal', badgeUrl: 'https://r2.thesportsdb.com/images/media/team/badge/uyhbfe1612467038.png' }).url).toBe('https://share.couchclubtv.com/team?name=Arsenal&b=s%2Fuyhbfe1612467038');
});

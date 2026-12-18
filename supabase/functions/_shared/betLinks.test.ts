import assert from 'node:assert/strict';
import { test } from 'node:test';

import { eventLink, eventOdds, findEvent, oddsSportKey, parseBetLinkRequest, sameTeam, type OddsEvent } from './betLinks.ts';

test('leagues map to the odds feed', () => {
  assert.equal(oddsSportKey('NFL'), 'americanfootball_nfl');
  assert.equal(oddsSportKey('English Premier League'), 'soccer_epl');
  assert.equal(oddsSportKey('Greek Super League'), 'soccer_greece_super_league');
  assert.equal(oddsSportKey('Curling'), undefined);
  assert.equal(oddsSportKey(undefined), undefined);
});

test('team names match across feeds', () => {
  assert.ok(sameTeam('Los Angeles Lakers', 'Lakers'));
  assert.ok(sameTeam('FC Barcelona', 'Barcelona'));
  assert.ok(sameTeam('Atlético Madrid', 'Atletico Madrid'));
  assert.ok(!sameTeam('Los Angeles Lakers', 'Los Angeles Clippers'));
  assert.ok(!sameTeam('New York Giants', 'New York Jets'));
});

const events: OddsEvent[] = [
  {
    home_team: 'Kansas City Chiefs',
    away_team: 'Buffalo Bills',
    commence_time: '2026-12-20T21:25:00Z',
    bookmakers: [
      { key: 'draftkings', link: 'https://sportsbook.draftkings.com/event/34620001' },
      { key: 'fanduel', link: null, markets: [{ link: 'https://sportsbook.fanduel.com/football/nfl/buffalo-bills-@-kansas-city-chiefs-33' }] },
      { key: 'betmgm', link: 'javascript:alert(1)' },
    ],
  },
  { home_team: 'Kansas City Chiefs', away_team: 'Buffalo Bills', commence_time: '2027-01-18T21:25:00Z', bookmakers: [] },
];

test('finds the same game by teams and start time', () => {
  const e = findEvent(events, { home: 'Kansas City Chiefs', away: 'Buffalo Bills', startsAt: '2026-12-20T21:25:00Z' });
  assert.equal(e?.commence_time, '2026-12-20T21:25:00Z');
  assert.ok(findEvent(events, { home: 'Bills', away: 'Chiefs', startsAt: '2026-12-20T22:00:00Z' }), 'either way round');
  assert.equal(findEvent(events, { home: 'Chiefs', away: 'Bills', startsAt: '2026-12-25T21:25:00Z' }), undefined, 'not a different week');
});

test('hands back only that sportsbook’s https link', () => {
  const e = events[0];
  assert.equal(eventLink(e, 'draftkings'), 'https://sportsbook.draftkings.com/event/34620001');
  assert.match(eventLink(e, 'fanduel') ?? '', /fanduel\.com/);
  assert.equal(eventLink(e, 'betmgm'), undefined);
  assert.equal(eventLink(e, 'fanatics'), undefined);
});

test('requests are checked', () => {
  assert.deepEqual(parseBetLinkRequest({ sportsbook: 'draftkings', home: 'A', away: 'B', startsAt: '2026-12-20T21:25:00Z' }), {
    sportsbook: 'draftkings',
    home: 'A',
    away: 'B',
    startsAt: '2026-12-20T21:25:00Z',
    leagueName: undefined,
  });
  assert.equal(parseBetLinkRequest({ sportsbook: 'draftkings', home: 'A' }), undefined);
  assert.equal(parseBetLinkRequest({ home: 'A', away: 'B', startsAt: 'x' })?.sportsbook, undefined, 'odds only');
  assert.equal(parseBetLinkRequest(null), undefined);
});

const priced: OddsEvent = {
  home_team: 'Lazio',
  away_team: 'Frosinone',
  commence_time: '2026-12-18T19:45:00Z',
  bookmakers: [
    { key: 'fanduel', title: 'FanDuel', markets: [{ key: 'h2h', outcomes: [{ name: 'Lazio', price: -120 }, { name: 'Frosinone', price: 330 }, { name: 'Draw', price: 260 }] }] },
    { key: 'draftkings', title: 'DraftKings', markets: [{ key: 'h2h', outcomes: [{ name: 'Lazio', price: -125 }, { name: 'Frosinone', price: 340 }, { name: 'Draw', price: 255 }] }] },
  ],
};

test('odds come from your sportsbook, matched to our home and away teams', () => {
  // Our feed has Frosinone at home; theirs lists Lazio first.
  const game = { home: 'Frosinone', away: 'SS Lazio', startsAt: '2026-12-18T19:45:00Z' };
  assert.deepEqual(eventOdds(priced, game, 'fanduel'), { book: 'FanDuel', home: 330, away: -120, draw: 260 });
  assert.deepEqual(eventOdds(priced, game), { book: 'DraftKings', home: 340, away: -125, draw: 255 }, 'DraftKings first otherwise');
  assert.equal(eventOdds(priced, game, 'betmgm')?.book, 'DraftKings', 'falls back when yours has none');
  assert.equal(eventOdds({ ...priced, bookmakers: [] }, game), undefined);
});

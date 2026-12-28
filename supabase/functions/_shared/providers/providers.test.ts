import assert from 'node:assert/strict';
import { test } from 'node:test';

import { looseName, normalizeEvent, statusOf, TheSportsDbProvider } from './thesportsdb.ts';
import { greekAppFor, hasGreekLetters, isGreekTvQuery, isNewSeries, newSeriesSince, normalizeTmdbTitle, pickTrailer, TmdbProvider } from './tmdb.ts';
import { ProviderError, type FetchFn } from './types.ts';

function fakeFetch(routes: Record<string, unknown>, calls: string[] = []): FetchFn {
  return async (url, init) => {
    calls.push(url);
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
    if (url.includes('themoviedb') && auth !== 'Bearer tok') return new Response('{}', { status: 401 });
    const key = Object.keys(routes).find((k) => url.includes(k));
    return key ? new Response(JSON.stringify(routes[key]), { status: 200 }) : new Response('{}', { status: 404 });
  };
}

test('TMDB search keeps movies and shows and normalizes them', async () => {
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/search/multi': {
      results: [
        { id: 1, media_type: 'movie', title: 'My Architect', release_date: '2003-11-12', popularity: 5 },
        { id: 2, media_type: 'tv', name: 'The World at War', first_air_date: '1973-10-31' },
        { id: 3, media_type: 'person', name: 'Someone' },
      ],
    },
  }));
  const results = await tmdb.searchTitles('war');
  assert.deepEqual(results.map((r) => [r.kind, r.name, r.year]), [
    ['movie', 'My Architect', 2003],
    ['show', 'The World at War', 1973],
  ]);
  assert.equal(results[1].popularity, 0);
  assert.deepEqual(results.map((r) => r.releaseDate), ['2003-11-12', '1973-10-31']);
});

test('a title with no release date yet has none', () => {
  assert.equal(normalizeTmdbTitle({ id: 1, title: 'Someday', release_date: '' }, 'movie').releaseDate, undefined);
});

test('TMDB getTitle reads genres and runtime', async () => {
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/tv/99': { id: 99, name: 'Abbott Elementary', first_air_date: '2021-12-07', genres: [{ name: 'Comedy' }], episode_run_time: [22] },
  }));
  const t = await tmdb.getTitle('show', '99');
  assert.deepEqual([t.name, t.genres, t.runtimeMinutes, t.externalId], ['Abbott Elementary', ['Comedy'], 22, '99']);
});

test('TMDB offers map to our offer types for one country', async () => {
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/movie/7/watch/providers': {
      results: {
        US: { link: 'https://example.test', flatrate: [{ provider_name: 'Netflix' }], rent: [{ provider_name: 'Apple TV' }] },
        GB: { flatrate: [{ provider_name: 'BBC iPlayer' }] },
      },
    },
  }));
  assert.deepEqual(await tmdb.getOffers('movie', '7', 'us'), [
    { service: 'Netflix', offer: 'subscription', country: 'US' },
    { service: 'Apple TV', offer: 'rent', country: 'US' },
  ]);
  assert.deepEqual(await tmdb.getOffers('movie', '7', 'CA'), []);
});

test('TMDB errors surface as ProviderError and never leak the token', async () => {
  const tmdb = new TmdbProvider('wrong', fakeFetch({}));
  await assert.rejects(tmdb.getTitle('movie', '1'), (err: unknown) => {
    assert.ok(err instanceof ProviderError);
    assert.equal(err.status, 401);
    assert.ok(!err.message.includes('wrong'));
    return true;
  });
});

test('TMDB search with a blank query makes no request', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({}, calls));
  assert.deepEqual(await tmdb.searchTitles('   '), []);
  assert.equal(calls.length, 0);
});

test('TheSportsDB lists teams for a known league', async () => {
  const calls: string[] = [];
  const sdb = new TheSportsDbProvider('123', fakeFetch({
    'lookup_all_teams.php?id=4387': { teams: [{ idTeam: '134860', strTeam: 'Boston Celtics', strTeamShort: 'BOS', strBadge: null }] },
  }, calls));
  const teams = await sdb.listTeams('nba');
  assert.deepEqual(teams, [{ provider: 'thesportsdb', externalId: '134860', leagueId: 'nba', name: 'Boston Celtics', shortName: 'BOS', badgeUrl: undefined }]);
  assert.match(calls[0], /\/api\/v1\/json\/123\/lookup_all_teams\.php\?id=4387$/);
  await assert.rejects(sdb.listTeams('curling'), /Unknown league/);
});

test('TheSportsDB fixtures get UTC times, league, status and scores', async () => {
  const sdb = new TheSportsDbProvider('123', fakeFetch({
    'eventsnext.php': {
      events: [{ idEvent: '1', idLeague: '4328', strHomeTeam: 'Arsenal', strAwayTeam: 'Chelsea', strTimestamp: '2026-11-29T16:30:00', strStatus: 'Not Started' }],
    },
  }));
  const [f] = await sdb.nextFixtures('133604');
  assert.equal(f.startsAt, '2026-11-29T16:30:00.000Z');
  assert.equal(f.leagueId, 'epl');
  assert.equal(f.status, 'scheduled');
  assert.equal(f.homeScore, undefined);
});

test('TheSportsDB status mapping', () => {
  const ev = (strStatus: string) => ({ idEvent: '1', strHomeTeam: 'A', strAwayTeam: 'B', strStatus });
  assert.equal(statusOf(ev('FT')), 'final');
  assert.equal(statusOf(ev('Match Finished')), 'final');
  assert.equal(statusOf(ev('Postponed')), 'postponed');
  assert.equal(statusOf(ev('PST')), 'postponed');
  assert.equal(statusOf(ev('CANC')), 'postponed');
  assert.equal(statusOf(ev('ABD')), 'postponed');
  assert.equal(statusOf(ev('AWD')), 'final');
  assert.equal(statusOf(ev('2H')), 'live');
  assert.equal(statusOf(ev('NS')), 'scheduled');
  const done = normalizeEvent({ ...ev('FT'), intHomeScore: '2', intAwayScore: '0', dateEvent: '2026-11-22', strTime: '15:00:00' }, 'epl');
  assert.deepEqual([done.homeScore, done.awayScore, done.startsAt], [2, 0, '2026-11-22T15:00:00.000Z']);
});

test('TMDB details bring trailer, offers and watch link in one call', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/tv/5': {
      id: 5, name: 'Only Murders in the Building', first_air_date: '2021-08-31', backdrop_path: '/b.jpg',
      videos: { results: [
        { key: 'teaser', site: 'YouTube', type: 'Teaser', official: true },
        { key: 'fan', site: 'YouTube', type: 'Trailer', official: false },
        { key: 'main', site: 'YouTube', type: 'Trailer', official: true },
      ] },
      'watch/providers': { results: { US: { link: 'https://tmdb.test/watch', flatrate: [{ provider_name: 'Hulu' }] } } },
    },
  }, calls));
  const d = await tmdb.getDetails('show', '5', 'us');
  assert.equal(d.trailerKey, 'main');
  assert.equal(d.backdropPath, '/b.jpg');
  assert.equal(d.watchLink, 'https://tmdb.test/watch');
  assert.deepEqual(d.offers, [{ service: 'Hulu', offer: 'subscription', country: 'US' }]);
  assert.ok(calls[0].includes('append_to_response=videos,watch/providers,keywords'));
});

test('TMDB details bring pictures only when asked', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/movie/7': {
      id: 7, title: 'Arrival',
      images: { backdrops: [{ file_path: '/low.jpg', vote_average: 1 }, { file_path: '/top.jpg', vote_average: 9 }] },
    },
  }, calls));
  assert.deepEqual((await tmdb.getDetails('movie', '7', 'US', true)).stills, ['/top.jpg', '/low.jpg']);
  assert.ok(calls[0].includes(',images&include_image_language=null'));
  assert.equal((await tmdb.getDetails('movie', '7', 'US')).stills, undefined);
  assert.ok(!calls[1].includes('images'));
});

test('trailer picker ignores non-YouTube videos and featurettes', () => {
  assert.equal(pickTrailer([{ key: 'v', site: 'Vimeo', type: 'Trailer' }, { key: 'f', site: 'YouTube', type: 'Featurette' }]), undefined);
});

test('TMDB trending films and shows separately', async () => {
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/trending/movie/week': { results: [{ id: 3, title: 'Sinners' }] },
    '/trending/tv/week': {
      results: [
        { id: 1, name: 'Pluribus', first_air_date: newSeriesSince(), genre_ids: [18, 10765] },
        { id: 2, name: '60 Minutes', first_air_date: '1968-09-24', genre_ids: [10763] },
        { id: 6, name: 'The Bear', first_air_date: '2022-06-23', genre_ids: [18, 35] },
        { id: 7, name: 'Late Night', first_air_date: newSeriesSince(), genre_ids: [10767, 35] },
        { id: 8, name: 'No date' },
      ],
    },
  }, []));
  assert.deepEqual((await tmdb.trendingOf('movie')).map((x) => [x.kind, x.name]), [['movie', 'Sinners']]);
  assert.deepEqual((await tmdb.trendingOf('show')).map((x) => [x.kind, x.name]), [['show', 'Pluribus']]);
  const calls: string[] = [];
  const paged = new TmdbProvider('tok', fakeFetch({ '/trending/movie/week?page=3': { results: [{ id: 4, title: 'Weapons' }] } }, calls));
  assert.deepEqual((await paged.trendingOf('movie', 3)).map((x) => x.name), ['Weapons']);
  const recs = new TmdbProvider('tok', fakeFetch({ '/movie/1/recommendations?page=2': { results: [{ id: 5, media_type: 'movie', title: 'Glass Onion' }] } }, calls));
  assert.deepEqual((await recs.recommendations('movie', '1', 2)).map((x) => x.name), ['Glass Onion']);
});

test('new series: started in the last two years and scripted', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  assert.equal(newSeriesSince(now), '2024-12-13');
  assert.equal(isNewSeries({ first_air_date: '2025-03-01', genre_ids: [18] }, now), true);
  assert.equal(isNewSeries({ first_air_date: '2024-12-13' }, now), true);
  assert.equal(isNewSeries({ first_air_date: '2024-12-12', genre_ids: [18] }, now), false);
  assert.equal(isNewSeries({ first_air_date: '2025-03-01', genre_ids: [10764] }, now), false);
  assert.equal(isNewSeries({ first_air_date: '2025-03-01', genre_ids: [99] }, now), false);
  assert.equal(isNewSeries({}, now), false);
});

test('TMDB popular shows on services ask for new series only', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/discover/tv': { results: [{ id: 1, name: 'Fresh', first_air_date: newSeriesSince() }, { id: 2, name: 'Old', first_air_date: '2001-01-01' }] },
    '/discover/movie': { results: [{ id: 3, title: 'Any Film', release_date: '1999-01-01' }] },
  }, calls));
  assert.deepEqual((await tmdb.popularOn('show', [8], 'US')).map((x) => x.name), ['Fresh']);
  assert.ok(calls[0].includes(`first_air_date.gte=${newSeriesSince()}`));
  assert.ok(calls[0].includes('without_genres=10763%2C10767%2C10764%2C10766%2C99'));
  assert.deepEqual((await tmdb.popularOn('movie', [8], 'US')).map((x) => x.name), ['Any Film']);
  assert.ok(!calls[1].includes('without_genres'));
});

test('TMDB recommendations, keywords and discover', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/movie/1/recommendations': { results: [{ id: 2, media_type: 'movie', title: 'Knives Out' }] },
    '/search/keyword': { results: [{ id: 9, name: 'whodunit' }] },
    '/discover/tv': { results: [{ id: 3, name: 'Poker Face' }] },
  }, calls));
  assert.deepEqual((await tmdb.recommendations('movie', '1')).map((x) => [x.kind, x.name]), [['movie', 'Knives Out']]);
  assert.deepEqual(await tmdb.searchKeywords('whodunit'), [{ id: 9, name: 'whodunit' }]);
  assert.deepEqual((await tmdb.discoverByKeywords('show', [9, 10])).map((x) => [x.kind, x.name]), [['show', 'Poker Face']]);
  assert.ok(calls.some((c) => c.includes('with_keywords=9%7C10')));
  assert.deepEqual(await tmdb.discoverByKeywords('show', []), []);
});

test('TheSportsDB team search covers any league, with league and sport', async () => {
  const sdb = new TheSportsDbProvider('123', fakeFetch({
    'searchteams.php?t=Olympiacos': { teams: [{ idTeam: '133775', strTeam: 'Olympiacos', strBadge: 'https://b.test/o.png', idLeague: '4336', strLeague: 'Greek Superleague', strSport: 'Soccer' }] },
    'eventslast.php?id=133775': { results: [{ idEvent: '9', idLeague: '4336', strLeague: 'Greek Superleague', strHomeTeam: 'Olympiacos', strAwayTeam: 'AEK', strTimestamp: '2026-12-01T18:00:00', strStatus: 'FT', intHomeScore: '2', intAwayScore: '1' }] },
  }));
  const [team] = await sdb.searchTeams('Olympiacos');
  assert.deepEqual([team.name, team.leagueId, team.leagueName, team.sport], ['Olympiacos', '4336', 'Greek Superleague', 'Soccer']);
  const [last] = await sdb.lastFixtures('133775');
  assert.deepEqual([last.status, last.homeScore, last.leagueName], ['final', 2, 'Greek Superleague']);
  assert.deepEqual(await sdb.searchTeams('o'), []);
  assert.deepEqual(await sdb.teamsInLeague('../x'), []);
});

test('team search finds other spellings in the browse leagues and drops non-matches', async () => {
  const sdb = new TheSportsDbProvider('spell-test', fakeFetch({
    // The free key answers every search with Arsenal.
    'searchteams.php': { teams: [{ idTeam: '133604', strTeam: 'Arsenal', idLeague: '4328' }] },
    'lookup_all_teams.php?id=4336': { teams: [
      { idTeam: '133775', strTeam: 'Olympiakos', strAlternate: 'Olympiacos Piraeus, Ολυμπιακός', idLeague: '4336', strLeague: 'Greek Superleague', strSport: 'Soccer' },
      { idTeam: '133776', strTeam: 'PAOK', strAlternate: 'PAOK FC', idLeague: '4336' },
    ] },
  }));
  assert.deepEqual((await sdb.searchTeams('Olympiacos')).map((t) => t.name), ['Olympiakos']);
  assert.deepEqual((await sdb.searchTeams('olympiakós')).map((t) => t.name), ['Olympiakos']);
  assert.deepEqual((await sdb.searchTeams('Arsenal')).map((t) => t.name), ['Arsenal']);
  assert.deepEqual(await sdb.searchTeams('Real Madrid'), []);
});

test('loose names ignore accents, club suffixes and k/c spellings', () => {
  assert.equal(looseName('Olympiakós FC'), looseName('Olympiacos'));
  assert.equal(looseName('Panathinaikos'), looseName('Panathinaicos'));
  assert.notEqual(looseName('PAOK'), looseName('AEK'));
});

test('Greek TV: spot Greek letters and searches for Greek shows as a whole', () => {
  assert.equal(hasGreekLetters('Το Καφέ της Χαράς'), true);
  assert.equal(hasGreekLetters('Maestro'), false);
  for (const q of ['Greek', 'greek shows', 'Greek TV series', 'shows from Greece', 'Ελληνικές σειρές', 'ελληνικες σειρες']) {
    assert.equal(isGreekTvQuery(q), true, q);
  }
  for (const q of ['My Big Fat Greek Wedding', 'Maestro', 'Grease', 'tv']) assert.equal(isGreekTvQuery(q), false, q);
});

test('TMDB search in Greek asks for Greek names', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/search/multi': { results: [{ id: 5, media_type: 'tv', name: 'Το Καφέ της Χαράς', first_air_date: '2003-10-01' }] },
  }, calls));
  const results = await tmdb.searchTitles('Καφέ της Χαράς');
  assert.deepEqual(results.map((r) => r.name), ['Το Καφέ της Χαράς']);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /language=el-GR/);
});

test('TMDB search for "greek shows" puts shows made in Greece first, without repeats', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/discover/tv': { results: [{ id: 10, name: 'Maestro' }, { id: 11, name: 'The Island' }] },
    '/search/multi': {
      results: [
        { id: 20, media_type: 'movie', title: 'My Big Fat Greek Wedding' },
        { id: 11, media_type: 'tv', name: 'The Island' },
      ],
    },
  }, calls));
  const results = await tmdb.searchTitles('greek shows');
  assert.deepEqual(results.map((r) => [r.kind, r.name]), [
    ['show', 'Maestro'],
    ['show', 'The Island'],
    ['movie', 'My Big Fat Greek Wedding'],
  ]);
  assert.ok(calls.some((u) => u.includes('with_origin_country=GR')));
  assert.ok(calls.every((u) => !u.includes('language=')));
});

test('TMDB search for one title does not fetch Greek TV', async () => {
  const calls: string[] = [];
  const tmdb = new TmdbProvider('tok', fakeFetch({ '/search/multi': { results: [] } }, calls));
  await tmdb.searchTitles('Maestro');
  assert.deepEqual(calls.length, 1);
});

test('Greek channels map to the apps that stream them', () => {
  assert.deepEqual(
    ['ANT1', 'ERT1', 'NET', 'Mega Channel', 'Alpha TV', 'Skai TV', 'Open TV', 'Star Channel', 'Netflix', 'BBC One'].map((n) => greekAppFor(n)?.service),
    ['ANT1+', 'ERTFLIX', 'ERTFLIX', 'Mega Play', 'Alpha', 'SKAI', 'OPEN', 'Star', undefined, undefined],
  );
});

test('TMDB details for a Greek show add where it streams in Greece, after the local country', async () => {
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/tv/8': {
      id: 8, name: 'Maestro', origin_country: ['GR'], networks: [{ name: 'Mega Channel' }, { name: 'ANT1' }],
      'watch/providers': { results: {
        US: { flatrate: [{ provider_name: 'Netflix' }] },
        GR: { flatrate: [{ provider_name: 'Mega Play' }] },
      } },
    },
  }));
  const d = await tmdb.getDetails('show', '8', 'US');
  assert.deepEqual(d.offers, [
    { service: 'Netflix', offer: 'subscription', country: 'US' },
    { service: 'Mega Play', offer: 'subscription', country: 'GR' },
    { service: 'ANT1+', offer: 'subscription', country: 'GR' },
  ]);
});

test('TMDB details for a non-Greek show stay local only', async () => {
  const tmdb = new TmdbProvider('tok', fakeFetch({
    '/tv/9': {
      id: 9, name: 'Severance', origin_country: ['US'], networks: [{ name: 'Apple TV+' }],
      'watch/providers': { results: { US: { flatrate: [{ provider_name: 'Apple TV Plus' }] }, GR: { flatrate: [{ provider_name: 'Apple TV Plus' }] } } },
    },
  }));
  assert.deepEqual((await tmdb.getDetails('show', '9', 'US')).offers, [{ service: 'Apple TV Plus', offer: 'subscription', country: 'US' }]);
});

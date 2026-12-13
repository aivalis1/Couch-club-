// Games on right now, for live sports rows on Watch, from ESPN's public
// scoreboard feed. Unlike the free TheSportsDB key it has live scores, the
// game clock and, for each game, the US channels and apps showing it.
// Kept free of Deno so it can be tested.
import type { FetchFn } from './providers/types.ts';

export interface LiveLeague {
  id: string;
  name: string;
  sport: string;
  /** ESPN's sport/league path. */
  path: string;
}

/**
 * Leagues a live sports row can pick from. Sport names match TheSportsDB's,
 * so followed teams line up. Keep in step with the app's LIVE_LEAGUES
 * (apps/mobile/src/lib/liveSports.ts).
 */
export const LIVE_LEAGUES: LiveLeague[] = [
  { id: 'epl', name: 'Premier League', sport: 'Soccer', path: 'soccer/eng.1' },
  { id: 'laliga', name: 'La Liga', sport: 'Soccer', path: 'soccer/esp.1' },
  { id: 'seriea', name: 'Serie A', sport: 'Soccer', path: 'soccer/ita.1' },
  { id: 'bundesliga', name: 'Bundesliga', sport: 'Soccer', path: 'soccer/ger.1' },
  { id: 'ligue1', name: 'Ligue 1', sport: 'Soccer', path: 'soccer/fra.1' },
  { id: 'greece', name: 'Greek Super League', sport: 'Soccer', path: 'soccer/gre.1' },
  { id: 'eredivisie', name: 'Eredivisie', sport: 'Soccer', path: 'soccer/ned.1' },
  { id: 'portugal', name: 'Primeira Liga', sport: 'Soccer', path: 'soccer/por.1' },
  { id: 'scotland', name: 'Scottish Premiership', sport: 'Soccer', path: 'soccer/sco.1' },
  { id: 'championship', name: 'EFL Championship', sport: 'Soccer', path: 'soccer/eng.2' },
  { id: 'mls', name: 'MLS', sport: 'Soccer', path: 'soccer/usa.1' },
  { id: 'ligamx', name: 'Liga MX', sport: 'Soccer', path: 'soccer/mex.1' },
  { id: 'ucl', name: 'Champions League', sport: 'Soccer', path: 'soccer/uefa.champions' },
  { id: 'uel', name: 'Europa League', sport: 'Soccer', path: 'soccer/uefa.europa' },
  { id: 'uecl', name: 'Conference League', sport: 'Soccer', path: 'soccer/uefa.europa.conf' },
  { id: 'facup', name: 'FA Cup', sport: 'Soccer', path: 'soccer/eng.fa' },
  { id: 'nfl', name: 'NFL', sport: 'American Football', path: 'football/nfl' },
  { id: 'cfb', name: 'College Football', sport: 'American Football', path: 'football/college-football' },
  { id: 'nba', name: 'NBA', sport: 'Basketball', path: 'basketball/nba' },
  { id: 'wnba', name: 'WNBA', sport: 'Basketball', path: 'basketball/wnba' },
  { id: 'cbb', name: "Men's College Basketball", sport: 'Basketball', path: 'basketball/mens-college-basketball' },
  { id: 'wcbb', name: "Women's College Basketball", sport: 'Basketball', path: 'basketball/womens-college-basketball' },
  { id: 'mlb', name: 'MLB', sport: 'Baseball', path: 'baseball/mlb' },
  { id: 'nhl', name: 'NHL', sport: 'Ice Hockey', path: 'hockey/nhl' },
];

export interface LiveGame {
  externalId: string;
  leagueId: string;
  leagueName: string;
  sport: string;
  homeTeamName: string;
  awayTeamName: string;
  homeBadge?: string;
  awayBadge?: string;
  homeScore?: number;
  awayScore?: number;
  startsAt: string;
  status: 'live' | 'scheduled';
  /** "54'", "Q3 4:12", "Top 5th": where the game is, while it's on. */
  clock?: string;
  /** US channels and apps showing it, as ESPN names them ("Peacock", "USA Net"). */
  broadcasts: string[];
}

interface EspnTeam {
  displayName?: string;
  shortDisplayName?: string;
  logo?: string;
}
interface EspnCompetitor {
  homeAway?: string;
  score?: string;
  team?: EspnTeam;
}
interface EspnEvent {
  id?: string;
  date?: string;
  status?: { type?: { state?: string; shortDetail?: string } };
  competitions?: {
    competitors?: EspnCompetitor[];
    broadcasts?: { names?: string[] }[];
    geoBroadcasts?: { media?: { shortName?: string } }[];
  }[];
}

const score = (v?: string) => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

/** One league's scoreboard as games that are on now or still to start. Finished ones are left out. */
export function parseScoreboard(body: unknown, league: LiveLeague): LiveGame[] {
  const events = ((body as { events?: EspnEvent[] } | null)?.events ?? []) as EspnEvent[];
  return events.flatMap((e) => {
    const state = e.status?.type?.state;
    if (state !== 'in' && state !== 'pre') return [];
    const comp = e.competitions?.[0];
    const home = comp?.competitors?.find((c) => c.homeAway === 'home');
    const away = comp?.competitors?.find((c) => c.homeAway === 'away');
    if (!e.id || !e.date || !home?.team?.displayName || !away?.team?.displayName) return [];
    const startsAt = new Date(e.date);
    if (Number.isNaN(startsAt.getTime())) return [];
    const names = [...(comp?.broadcasts ?? []).flatMap((b) => b.names ?? []), ...(comp?.geoBroadcasts ?? []).map((b) => b.media?.shortName ?? '')];
    const live = state === 'in';
    return [
      {
        externalId: `espn:${e.id}`,
        leagueId: league.id,
        leagueName: league.name,
        sport: league.sport,
        homeTeamName: home.team.displayName,
        awayTeamName: away.team.displayName,
        homeBadge: home.team.logo,
        awayBadge: away.team.logo,
        homeScore: live ? score(home.score) : undefined,
        awayScore: live ? score(away.score) : undefined,
        startsAt: startsAt.toISOString(),
        status: live ? 'live' : 'scheduled',
        clock: live ? e.status?.type?.shortDetail : undefined,
        broadcasts: [...new Set(names.map((n) => n.trim()).filter(Boolean))],
      } satisfies LiveGame,
    ];
  });
}

const ID = /^[a-z0-9]{2,16}$/;

/** The league ids asked for that we know, each once; every league when none are given. */
export function parseLeagueIds(raw: unknown): string[] {
  const known = new Set(LIVE_LEAGUES.map((l) => l.id));
  const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && ID.test(x) && known.has(x)) : [];
  return ids.length ? [...new Set(ids)] : LIVE_LEAGUES.map((l) => l.id);
}

/** How far ahead "starting soon" looks. */
export const SOON_MS = 3 * 60 * 60 * 1000;
const CACHE_MS = 60 * 1000;
const BASE = 'https://site.api.espn.com/apis/site/v2/sports';

// Shared by every request the function instance serves, so a busy minute costs one fetch per league.
const boards = new Map<string, { at: number; games: Promise<LiveGame[]> }>();

function leagueGames(fetchFn: FetchFn, league: LiveLeague, now: number): Promise<LiveGame[]> {
  const hit = boards.get(league.id);
  if (hit && now - hit.at < CACHE_MS) return hit.games;
  const games = fetchFn(`${BASE}/${league.path}/scoreboard`, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; CouchClub/1.0)' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`espn ${r.status}`))))
    .then((body) => {
      if (!Array.isArray((body as { events?: unknown } | null)?.events)) throw new Error('no events in the answer');
      return parseScoreboard(body, league);
    });
  // A failed league is retried on the next request, and doesn't sink the others.
  games.catch((err) => {
    console.error('live scores failed', league.id, err instanceof Error ? err.message : err);
    boards.delete(league.id);
  });
  boards.set(league.id, { at: now, games });
  return games.catch(() => []);
}

/** Games on now in these leagues, and those starting in the next three hours. */
export async function liveGames(fetchFn: FetchFn, leagueIds: string[], now = Date.now()): Promise<{ live: LiveGame[]; soon: LiveGame[] }> {
  const leagues = LIVE_LEAGUES.filter((l) => leagueIds.includes(l.id));
  const all = (await Promise.all(leagues.map((l) => leagueGames(fetchFn, l, now)))).flat();
  const byStart = (a: LiveGame, b: LiveGame) => Date.parse(a.startsAt) - Date.parse(b.startsAt);
  return {
    live: all.filter((g) => g.status === 'live').sort(byStart),
    soon: all.filter((g) => g.status === 'scheduled' && Date.parse(g.startsAt) - now < SOON_MS).sort(byStart),
  };
}

/** For tests: forget cached scoreboards. */
export function clearLiveCache() {
  boards.clear();
}

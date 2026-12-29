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
export interface EspnEvent {
  id?: string;
  date?: string;
  status?: { type?: { state?: string; completed?: boolean; shortDetail?: string } };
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

/** How far ahead "starting soon" looks when the app doesn't say. */
export const SOON_MS = 3 * 60 * 60 * 1000;
/** The furthest ahead the app may ask for. */
export const MAX_AHEAD_MS = 48 * 60 * 60 * 1000;
const CACHE_MS = 60 * 1000;
// Later days' boards only change when a game is moved, so they are kept longer.
const LATER_CACHE_MS = 10 * 60 * 1000;
const BASE = 'https://site.api.espn.com/apis/site/v2/sports';
const DAY_MS = 24 * 60 * 60 * 1000;
// ESPN's days run on US Eastern time; a fixed UTC-5 is close enough to pick which days to ask for.
const ESPN_OFFSET_MS = -5 * 60 * 60 * 1000;

/** Up to when the app wants games: what it asked for, kept between three hours and two days from now. */
export function parseUntil(raw: unknown, now = Date.now()): number {
  const t = typeof raw === 'string' ? Date.parse(raw) : typeof raw === 'number' ? raw : NaN;
  if (!Number.isFinite(t)) return now + SOON_MS;
  return Math.min(Math.max(t, now + SOON_MS), now + MAX_AHEAD_MS);
}

/** ESPN's day for a time, as YYYYMMDD. */
export function espnDay(ms: number): string {
  return new Date(ms + ESPN_OFFSET_MS).toISOString().slice(0, 10).replace(/-/g, '');
}

/** The days after today (on ESPN's clock) that run up to `until`. */
export function laterDays(now: number, until: number): string[] {
  const today = espnDay(now);
  const days: string[] = [];
  for (let t = now + DAY_MS; ; t += DAY_MS) {
    const day = espnDay(Math.min(t, until));
    if (day !== today && !days.includes(day)) days.push(day);
    if (t >= until) break;
  }
  return days;
}

// Shared by every request the function instance serves, so a busy minute costs one fetch per league.
const boards = new Map<string, { at: number; games: Promise<LiveGame[]> }>();

/** One league's board: today's when no day is given (with games on now), or a later day's. */
function leagueGames(fetchFn: FetchFn, league: LiveLeague, now: number, day?: string): Promise<LiveGame[]> {
  const key = day ? `${league.id}:${day}` : league.id;
  const hit = boards.get(key);
  if (hit && now - hit.at < (day ? LATER_CACHE_MS : CACHE_MS)) return hit.games;
  const url = `${BASE}/${league.path}/scoreboard${day ? `?dates=${day}` : ''}`;
  const games = fetchFn(url, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; CouchClub/1.0)' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`espn ${r.status}`))))
    .then((body) => {
      if (!Array.isArray((body as { events?: unknown } | null)?.events)) throw new Error('no events in the answer');
      return parseScoreboard(body, league);
    });
  // A failed league is retried on the next request, and doesn't sink the others.
  games.catch((err) => {
    console.error('live scores failed', key, err instanceof Error ? err.message : err);
    boards.delete(key);
  });
  boards.set(key, { at: now, games });
  return games.catch(() => []);
}

/** Games on now in these leagues, and those starting before `until` (three hours from now unless the app asks for more). */
export async function liveGames(
  fetchFn: FetchFn,
  leagueIds: string[],
  now = Date.now(),
  until = now + SOON_MS,
): Promise<{ live: LiveGame[]; soon: LiveGame[] }> {
  const leagues = LIVE_LEAGUES.filter((l) => leagueIds.includes(l.id));
  const days = [undefined, ...laterDays(now, until)];
  const boardsNeeded = leagues.flatMap((l) => days.map((d) => leagueGames(fetchFn, l, now, d)));
  // The same game can be on two days' boards; keep it once.
  const all = [...new Map((await Promise.all(boardsNeeded)).flat().map((g) => [g.externalId, g])).values()];
  const byStart = (a: LiveGame, b: LiveGame) => Date.parse(a.startsAt) - Date.parse(b.startsAt);
  return {
    live: all.filter((g) => g.status === 'live').sort(byStart),
    soon: all.filter((g) => g.status === 'scheduled' && Date.parse(g.startsAt) < until).sort(byStart),
  };
}

/** For tests: forget cached scoreboards. */
export function clearLiveCache() {
  boards.clear();
}

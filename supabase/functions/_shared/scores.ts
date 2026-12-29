// The latest score for games people posted: where each one stands now, and the
// final score once it's over. Asked for by the app while a game post is on screen.
// Kept free of Deno so it can be tested.
import { espnDay, LIVE_LEAGUES, type EspnEvent, type LiveLeague } from './liveSports.ts';
import { looseName, normalizeEvent } from './providers/thesportsdb.ts';
import type { FetchFn } from './providers/types.ts';

/** A posted game, as much of it as finding it again takes. */
export interface ScoreAsk {
  id: string;
  leagueId?: string;
  home: string;
  away: string;
  startsAt: string;
}

export interface GameScore {
  /** The id the game was asked for with. */
  id: string;
  status: 'scheduled' | 'live' | 'final' | 'postponed';
  homeScore?: number;
  awayScore?: number;
  /** "54'", "Q3 4:12": where the game is, while it's on. */
  clock?: string;
}

/** The most games one request can ask about. */
export const MAX_SCORES = 40;

const GAME_ID = /^(espn:)?\d{1,12}$/;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** The games asked about, each once, leaving out any that make no sense. */
export function parseScoreAsks(raw: unknown): ScoreAsk[] {
  if (!Array.isArray(raw)) return [];
  const asks = new Map<string, ScoreAsk>();
  for (const g of raw.slice(0, MAX_SCORES) as (Record<string, unknown> | null)[]) {
    const id = text(g?.id, 20);
    const home = text(g?.home, 80);
    const away = text(g?.away, 80);
    const at = Date.parse(text(g?.startsAt, 40));
    if (!GAME_ID.test(id) || !home || !away || !Number.isFinite(at)) continue;
    asks.set(id, { id, leagueId: text(g?.leagueId, 16) || undefined, home, away, startsAt: new Date(at).toISOString() });
  }
  return [...asks.values()];
}

/** TheSportsDB's league ids (on games from team pages) as ours, so those games get live scores too. */
const FROM_SPORTSDB: Record<string, string> = {
  '4328': 'epl',
  '4329': 'championship',
  '4330': 'scotland',
  '4331': 'bundesliga',
  '4332': 'seriea',
  '4334': 'ligue1',
  '4335': 'laliga',
  '4336': 'greece',
  '4337': 'eredivisie',
  '4344': 'portugal',
  '4346': 'mls',
  '4350': 'ligamx',
  '4480': 'ucl',
  '4481': 'uel',
  '4391': 'nfl',
  '4387': 'nba',
  '4424': 'mlb',
  '4380': 'nhl',
};

const leagueOf = (ask: ScoreAsk): LiveLeague | undefined => {
  const id = FROM_SPORTSDB[ask.leagueId ?? ''] ?? ask.leagueId;
  return LIVE_LEAGUES.find((l) => l.id === id);
};

// College boards only list the ranked teams' games unless asked for every one.
const EVERY_GAME: Record<string, string> = { cfb: '&groups=80&limit=300', cbb: '&groups=50&limit=400', wcbb: '&groups=50&limit=400' };

interface BoardGame extends Omit<GameScore, 'id'> {
  id: string;
  home: string;
  away: string;
  startsAt: number;
}

const score = (v?: string) => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

/** Every game on a scoreboard, finished ones included. */
export function parseBoard(body: unknown): BoardGame[] {
  const events = ((body as { events?: EspnEvent[] } | null)?.events ?? []) as EspnEvent[];
  return events.flatMap((e) => {
    const type = e.status?.type;
    const sides = e.competitions?.[0]?.competitors;
    const home = sides?.find((c) => c.homeAway === 'home');
    const away = sides?.find((c) => c.homeAway === 'away');
    if (!e.id || !e.date || !home?.team?.displayName || !away?.team?.displayName) return [];
    // A game that was called off is also "post", but not completed.
    const status = type?.state === 'in' ? 'live' : type?.state === 'post' ? (type.completed === false ? 'postponed' : 'final') : 'scheduled';
    const scored = status === 'live' || status === 'final';
    return [
      {
        id: `espn:${e.id}`,
        home: home.team.displayName,
        away: away.team.displayName,
        startsAt: Date.parse(e.date),
        status,
        homeScore: scored ? score(home.score) : undefined,
        awayScore: scored ? score(away.score) : undefined,
        clock: status === 'live' ? type?.shortDetail : undefined,
      } satisfies BoardGame,
    ];
  });
}

/** The same team in both feeds, allowing for one name being longer ("Olympiacos", "Olympiacos Piraeus"). */
function sameTeam(a: string, b: string): boolean {
  const [short, long] = [looseName(a), looseName(b)].sort((x, y) => x.length - y.length);
  return !!short && (short === long || (short.length >= 5 && long.startsWith(short)));
}

/** The posted game on its day's board: by its id, or by both teams (the closest start, for a doubleheader). */
export function findGame(board: BoardGame[], ask: ScoreAsk): BoardGame | undefined {
  if (ask.id.startsWith('espn:')) return board.find((g) => g.id === ask.id);
  const off = (g: BoardGame) => Math.abs(g.startsAt - Date.parse(ask.startsAt));
  return board.filter((g) => sameTeam(g.home, ask.home) && sameTeam(g.away, ask.away)).sort((a, b) => off(a) - off(b))[0];
}

const BASE = 'https://site.api.espn.com/apis/site/v2/sports';
const SDB = 'https://www.thesportsdb.com/api/v1/json';
const FRESH_MS = 30 * 1000;
// Once every game is over the scores don't change.
const SETTLED_MS = 6 * 60 * 60 * 1000;
const KEEP_AT_MOST = 300;

// Shared by every request the function instance serves, so a busy feed costs one fetch per league and day.
const cache = new Map<string, { until: number; value: Promise<unknown> }>();

function cached<T>(key: string, now: number, load: () => Promise<T>, settled: (v: T) => boolean): Promise<T | undefined> {
  const hit = cache.get(key);
  if (hit && now < hit.until) return hit.value as Promise<T | undefined>;
  if (cache.size >= KEEP_AT_MOST) cache.clear();
  // One that fails is tried again next time, and doesn't sink the others.
  const entry = { until: now + FRESH_MS, value: undefined as unknown as Promise<T | undefined> };
  entry.value = load().then(
    (v) => {
      if (settled(v)) entry.until = now + SETTLED_MS;
      return v;
    },
    (err) => {
      console.error('score failed', key, err instanceof Error ? err.message : err);
      if (cache.get(key) === entry) cache.delete(key);
      return undefined;
    },
  );
  cache.set(key, entry);
  return entry.value;
}

async function getJson(fetchFn: FetchFn, url: string): Promise<unknown> {
  const r = await fetchFn(url, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; CouchClub/1.0)' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function board(fetchFn: FetchFn, league: LiveLeague, day: string, now: number): Promise<BoardGame[] | undefined> {
  const url = `${BASE}/${league.path}/scoreboard?dates=${day}${EVERY_GAME[league.id] ?? ''}`;
  return cached(
    `${league.id}:${day}`,
    now,
    async () => parseBoard(await getJson(fetchFn, url)),
    (games) => games.length > 0 && games.every((g) => g.status === 'final'),
  );
}

/** One game from TheSportsDB, for leagues ESPN's list doesn't cover. */
function lookup(fetchFn: FetchFn, key: string, ask: ScoreAsk, now: number): Promise<GameScore | undefined> {
  return cached(
    `sdb:${ask.id}`,
    now,
    async () => {
      const body = (await getJson(fetchFn, `${SDB}/${encodeURIComponent(key)}/lookupevent.php?id=${ask.id}`)) as { events?: Parameters<typeof normalizeEvent>[0][] | null };
      // The free key can answer with some other game, so make sure it's this one.
      const event = body.events?.find((e) => e.idEvent === ask.id);
      if (!event) return undefined;
      const { status, homeScore, awayScore } = normalizeEvent(event, '');
      return { id: ask.id, status, homeScore, awayScore };
    },
    (s) => s?.status === 'final',
  );
}

/** Where each game stands. Games that can't be found are left out, so the app keeps what the post says. */
export async function gameScores(fetchFn: FetchFn, sdbKey: string, asks: ScoreAsk[], now = Date.now()): Promise<GameScore[]> {
  const found = await Promise.all(
    asks.map(async (ask): Promise<GameScore | undefined> => {
      const league = leagueOf(ask);
      const game = league && findGame((await board(fetchFn, league, espnDay(Date.parse(ask.startsAt)), now)) ?? [], ask);
      if (game) return { id: ask.id, status: game.status, homeScore: game.homeScore, awayScore: game.awayScore, clock: game.clock };
      return ask.id.startsWith('espn:') ? undefined : lookup(fetchFn, sdbKey, ask, now);
    }),
  );
  return found.filter((s): s is GameScore => !!s);
}

/** For tests: forget cached scores. */
export function clearScoreCache() {
  cache.clear();
}

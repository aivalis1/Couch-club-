// Team schedules for the Sports parts of Watch, kept free of Deno so they can be tested.
import { parseLeagueIds, parseUntil } from './liveSports.ts';
import type { ProviderFixture, TeamDirectory } from './providers/types.ts';
import { parseScoreAsks, type ScoreAsk } from './scores.ts';

const ID = /^\d{1,10}$/;

export type SportsRequest =
  | { action: 'search'; q: string }
  | { action: 'league'; leagueId: string }
  | { action: 'leagues' }
  | { action: 'schedule'; teamId: string }
  | { action: 'games'; teamIds: string[] }
  | { action: 'live'; leagueIds: string[]; until: number }
  | { action: 'scores'; games: ScoreAsk[] };

export function parseSportsRequest(body: unknown): SportsRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  switch (b.action) {
    case 'search': {
      const q = typeof b.q === 'string' ? b.q.trim().slice(0, 60) : '';
      return q.length >= 2 ? { action: 'search', q } : undefined;
    }
    case 'league':
      return typeof b.leagueId === 'string' && ID.test(b.leagueId) ? { action: 'league', leagueId: b.leagueId } : undefined;
    case 'leagues':
      return { action: 'leagues' };
    case 'schedule':
      return typeof b.teamId === 'string' && ID.test(b.teamId) ? { action: 'schedule', teamId: b.teamId } : undefined;
    case 'games': {
      const ids = Array.isArray(b.teamIds) ? b.teamIds.filter((x): x is string => typeof x === 'string' && ID.test(x)) : [];
      return ids.length ? { action: 'games', teamIds: [...new Set(ids)].slice(0, 15) } : undefined;
    }
    case 'live':
      return { action: 'live', leagueIds: parseLeagueIds(b.leagues), until: parseUntil(b.until) };
    case 'scores': {
      const games = parseScoreAsks(b.games);
      return games.length ? { action: 'scores', games } : undefined;
    }
    default:
      return undefined;
  }
}

// The free data feed doesn't send live updates, so a game counts as on now
// from kick-off until it is marked final, or for three hours at most.
const ON_FOR_MS = 3 * 60 * 60 * 1000;

// A game the feed still calls live long after kick-off is a stale status, not a game on now.
const LIVE_AT_MOST_MS = 6 * 60 * 60 * 1000;

export function isOnNow(f: ProviderFixture, now: number): boolean {
  if (f.status !== 'live' && f.status !== 'scheduled') return false;
  if (!f.startsAt) return f.status === 'live';
  const start = Date.parse(f.startsAt);
  if (f.status === 'live') return now - start < LIVE_AT_MOST_MS;
  return start <= now && now - start < ON_FOR_MS;
}

export interface Schedule {
  live: ProviderFixture[];
  next: ProviderFixture[];
  past: ProviderFixture[];
}

function split(fixtures: ProviderFixture[], now: number): Schedule {
  const seen = new Set<string>();
  const unique = fixtures.filter((f) => f.startsAt && !seen.has(f.externalId) && seen.add(f.externalId));
  const byStart = (a: ProviderFixture, b: ProviderFixture) => Date.parse(a.startsAt) - Date.parse(b.startsAt);
  const live = unique.filter((f) => isOnNow(f, now)).sort(byStart);
  const next = unique.filter((f) => !isOnNow(f, now) && (f.status === 'scheduled' || f.status === 'postponed') && Date.parse(f.startsAt) > now).sort(byStart);
  const past = unique.filter((f) => f.status === 'final').sort((a, b) => byStart(b, a));
  return { live, next, past };
}

/** One team's page: on now, coming up, and recent results. */
export async function teamSchedule(dir: TeamDirectory, teamId: string, now = Date.now()): Promise<Schedule> {
  const [next, last] = await Promise.all([
    dir.nextFixtures(teamId).catch(() => [] as ProviderFixture[]),
    dir.lastFixtures(teamId).catch(() => [] as ProviderFixture[]),
  ]);
  return split([...next, ...last], now);
}

/** Every followed team's games together: what's on now, and the next two weeks. */
export async function myGames(dir: TeamDirectory, teamIds: string[], now = Date.now()): Promise<Omit<Schedule, 'past'>> {
  const all = (await Promise.all(teamIds.map((id) => teamSchedule(dir, id, now)))).flatMap((s) => [...s.live, ...s.next]);
  const { live, next } = split(all, now);
  const twoWeeks = now + 14 * 24 * 60 * 60 * 1000;
  return { live, next: next.filter((f) => Date.parse(f.startsAt) < twoWeeks).slice(0, 20) };
}

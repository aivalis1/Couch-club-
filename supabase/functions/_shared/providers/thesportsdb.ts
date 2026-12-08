import {
  type FetchFn,
  type FixtureStatus,
  getJson,
  type ProviderFixture,
  type ProviderTeam,
  type SportsProvider,
} from './types.ts';

// TheSportsDB v1 JSON API. The free key ("123") is enough for development;
// the paid Single Developer tier adds full schedules and 2-minute live scores.

const BASE = 'https://www.thesportsdb.com/api/v1/json';

/** Couch Club league IDs mapped to TheSportsDB league IDs. */
export const THESPORTSDB_LEAGUES: Record<string, string> = {
  nfl: '4391',
  nba: '4387',
  mlb: '4424',
  nhl: '4380',
  epl: '4328',
};

interface SdbTeam {
  idTeam: string;
  strTeam: string;
  strTeamShort?: string | null;
  strBadge?: string | null;
}

interface SdbEvent {
  idEvent: string;
  idHomeTeam?: string | null;
  idAwayTeam?: string | null;
  strHomeTeam: string;
  strAwayTeam: string;
  strTimestamp?: string | null;
  dateEvent?: string | null;
  strTime?: string | null;
  strStatus?: string | null;
  intHomeScore?: string | null;
  intAwayScore?: string | null;
  idLeague?: string | null;
}

function toIsoUtc(e: SdbEvent): string {
  const raw = e.strTimestamp ?? (e.dateEvent ? `${e.dateEvent}T${e.strTime ?? '00:00:00'}` : '');
  if (!raw) return '';
  // TheSportsDB timestamps are UTC but often lack a zone suffix.
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`).toISOString();
}

export function statusOf(e: SdbEvent): FixtureStatus {
  const s = (e.strStatus ?? '').toLowerCase();
  if (['ft', 'aet', 'pen', 'match finished', 'final', 'finished'].some((x) => s === x || s.startsWith(x))) return 'final';
  if (s.includes('postponed') || s.includes('cancel')) return 'postponed';
  if (s && !['ns', 'not started', 'scheduled', 'tbd'].includes(s)) return 'live';
  return 'scheduled';
}

const score = (v?: string | null) => (v == null || v === '' ? undefined : Number(v));

export function normalizeEvent(e: SdbEvent, leagueId: string): ProviderFixture {
  return {
    provider: 'thesportsdb',
    externalId: e.idEvent,
    leagueId,
    homeTeamId: e.idHomeTeam ?? undefined,
    awayTeamId: e.idAwayTeam ?? undefined,
    homeTeamName: e.strHomeTeam,
    awayTeamName: e.strAwayTeam,
    startsAt: toIsoUtc(e),
    status: statusOf(e),
    homeScore: score(e.intHomeScore),
    awayScore: score(e.intAwayScore),
  };
}

export class TheSportsDbProvider implements SportsProvider {
  readonly name = 'thesportsdb';
  private readonly key: string;
  private readonly fetchFn: FetchFn;

  constructor(apiKey = '123', fetchFn: FetchFn = fetch) {
    this.key = apiKey;
    this.fetchFn = fetchFn;
  }

  private get(endpoint: string): Promise<unknown> {
    return getJson(this.fetchFn, this.name, `${BASE}/${encodeURIComponent(this.key)}/${endpoint}`);
  }

  async listTeams(leagueId: string): Promise<ProviderTeam[]> {
    const sdbLeague = THESPORTSDB_LEAGUES[leagueId];
    if (!sdbLeague) throw new Error(`Unknown league: ${leagueId}`);
    const data = (await this.get(`lookup_all_teams.php?id=${sdbLeague}`)) as { teams?: SdbTeam[] | null };
    return (data.teams ?? []).map((t) => ({
      provider: this.name,
      externalId: t.idTeam,
      leagueId,
      name: t.strTeam,
      shortName: t.strTeamShort ?? undefined,
      badgeUrl: t.strBadge ?? undefined,
    }));
  }

  async nextFixtures(teamExternalId: string): Promise<ProviderFixture[]> {
    const data = (await this.get(`eventsnext.php?id=${encodeURIComponent(teamExternalId)}`)) as {
      events?: SdbEvent[] | null;
    };
    const byLeague = Object.fromEntries(Object.entries(THESPORTSDB_LEAGUES).map(([ours, theirs]) => [theirs, ours]));
    return (data.events ?? []).map((e) => normalizeEvent(e, byLeague[e.idLeague ?? ''] ?? 'unknown'));
  }
}

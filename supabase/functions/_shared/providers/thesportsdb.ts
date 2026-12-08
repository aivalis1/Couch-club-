import {
  type FetchFn,
  type FixtureStatus,
  getJson,
  type ProviderFixture,
  type ProviderTeam,
  type SportsProvider,
  type TeamDirectory,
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

/** Leagues the team picker offers to browse, by TheSportsDB league ID. */
export const BROWSE_LEAGUES: { id: string; name: string; sport: string }[] = [
  { id: '4328', name: 'Premier League', sport: 'Soccer' },
  { id: '4335', name: 'La Liga', sport: 'Soccer' },
  { id: '4332', name: 'Serie A', sport: 'Soccer' },
  { id: '4331', name: 'Bundesliga', sport: 'Soccer' },
  { id: '4334', name: 'Ligue 1', sport: 'Soccer' },
  { id: '4336', name: 'Greek Super League', sport: 'Soccer' },
  { id: '4337', name: 'Eredivisie', sport: 'Soccer' },
  { id: '4344', name: 'Primeira Liga', sport: 'Soccer' },
  { id: '4330', name: 'Scottish Premiership', sport: 'Soccer' },
  { id: '4346', name: 'MLS', sport: 'Soccer' },
  { id: '4391', name: 'NFL', sport: 'American Football' },
  { id: '4387', name: 'NBA', sport: 'Basketball' },
  { id: '4424', name: 'MLB', sport: 'Baseball' },
  { id: '4380', name: 'NHL', sport: 'Ice Hockey' },
];

interface SdbTeam {
  idTeam: string;
  strTeam: string;
  strTeamShort?: string | null;
  strAlternate?: string | null;
  strBadge?: string | null;
  idLeague?: string | null;
  strLeague?: string | null;
  strSport?: string | null;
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
  strLeague?: string | null;
  strHomeTeamBadge?: string | null;
  strAwayTeamBadge?: string | null;
  strVenue?: string | null;
}

function toIsoUtc(e: SdbEvent): string {
  const raw = e.strTimestamp ?? (e.dateEvent ? `${e.dateEvent}T${e.strTime ?? '00:00:00'}` : '');
  if (!raw) return '';
  // TheSportsDB timestamps are UTC but often lack a zone suffix.
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`).toISOString();
}

export function statusOf(e: SdbEvent): FixtureStatus {
  const s = (e.strStatus ?? '').toLowerCase();
  if (['ft', 'aet', 'pen', 'match finished', 'final', 'finished', 'awd', 'awarded', 'wo'].some((x) => s === x || s.startsWith(x))) return 'final';
  // PST postponed, CANC cancelled, ABD abandoned, SUSP suspended: not being played now.
  if (['pst', 'postp', 'canc', 'abd', 'aband', 'susp'].some((x) => s.startsWith(x)) || s.includes('postponed') || s.includes('cancel')) return 'postponed';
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
    leagueName: e.strLeague ?? undefined,
    homeBadge: e.strHomeTeamBadge ?? undefined,
    awayBadge: e.strAwayTeamBadge ?? undefined,
    venue: e.strVenue ?? undefined,
  };
}

const toTeam = (t: SdbTeam, leagueId?: string): ProviderTeam => ({
  provider: 'thesportsdb',
  externalId: t.idTeam,
  leagueId: leagueId ?? t.idLeague ?? '',
  name: t.strTeam,
  shortName: t.strTeamShort ?? undefined,
  badgeUrl: t.strBadge ?? undefined,
  leagueName: t.strLeague ?? undefined,
  sport: t.strSport ?? undefined,
});

/** Folds accents, case and common spelling swaps (Olympiacos / Olympiakos / Olympiakós). */
export function looseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|afc|cfp|bc|fk|sk|pae|the)\b/g, ' ')
    .replace(/k/g, 'c')
    .replace(/ph/g, 'f')
    .replace(/[^a-z0-9]+/g, '');
}

function teamMatches(t: SdbTeam, q: string): boolean {
  const names = [t.strTeam, t.strTeamShort ?? '', ...(t.strAlternate ?? '').split(',')];
  return names.some((n) => {
    const name = looseName(n);
    return name.length > 0 && name.includes(q);
  });
}

const DIRECTORY_TTL_MS = 6 * 60 * 60 * 1000;
// Shared by every request the function instance serves, so the leagues are fetched a few times a day, not per search.
const directories = new Map<string, { at: number; teams: Promise<SdbTeam[]> }>();

export class TheSportsDbProvider implements SportsProvider, TeamDirectory {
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
    return (data.teams ?? []).map((t) => {
      const { leagueName: _l, sport: _s, ...team } = toTeam(t, leagueId);
      return team;
    });
  }

  /** Every team in the browse leagues, kept for a few hours, so search can match other spellings. */
  private browseTeams(now = Date.now()): Promise<SdbTeam[]> {
    const cached = directories.get(this.key);
    if (cached && now - cached.at <= DIRECTORY_TTL_MS) return cached.teams;
    const teams = Promise.all(
      BROWSE_LEAGUES.map((l) =>
        (this.get(`lookup_all_teams.php?id=${l.id}`) as Promise<{ teams?: SdbTeam[] | null }>)
          .then((d) => d.teams ?? [])
          .catch(() => [] as SdbTeam[]),
      ),
    ).then((lists) => lists.flat());
    directories.set(this.key, { at: now, teams });
    return teams;
  }

  /**
   * TheSportsDB's own search only matches its exact spelling, so the browse leagues are searched
   * too, by name, short name and alternate names, ignoring accents and k/c swaps.
   */
  async searchTeams(query: string): Promise<ProviderTeam[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const loose = looseName(q);
    const [direct, browse] = await Promise.all([
      (this.get(`searchteams.php?t=${encodeURIComponent(q)}`) as Promise<{ teams?: SdbTeam[] | null }>)
        .then((d) => d.teams ?? [])
        .catch(() => [] as SdbTeam[]),
      loose.length >= 2 ? this.browseTeams() : Promise.resolve([] as SdbTeam[]),
    ]);
    // The free key answers every search with Arsenal, so keep only teams that really match.
    const seen = new Set<string>();
    return [...direct, ...browse]
      .filter((t) => teamMatches(t, loose) && !seen.has(t.idTeam) && seen.add(t.idTeam))
      .slice(0, 30)
      .map((t) => toTeam(t));
  }

  async teamsInLeague(providerLeagueId: string): Promise<ProviderTeam[]> {
    if (!/^\d{1,8}$/.test(providerLeagueId)) return [];
    const data = (await this.get(`lookup_all_teams.php?id=${providerLeagueId}`)) as { teams?: SdbTeam[] | null };
    return (data.teams ?? []).map((t) => toTeam(t));
  }

  async lastFixtures(teamExternalId: string): Promise<ProviderFixture[]> {
    const data = (await this.get(`eventslast.php?id=${encodeURIComponent(teamExternalId)}`)) as { results?: SdbEvent[] | null };
    return (data.results ?? []).map((e) => normalizeEvent(e, e.idLeague ?? 'unknown'));
  }

  async nextFixtures(teamExternalId: string): Promise<ProviderFixture[]> {
    const data = (await this.get(`eventsnext.php?id=${encodeURIComponent(teamExternalId)}`)) as {
      events?: SdbEvent[] | null;
    };
    const byLeague = Object.fromEntries(Object.entries(THESPORTSDB_LEAGUES).map(([ours, theirs]) => [theirs, ours]));
    return (data.events ?? []).map((e) => normalizeEvent(e, byLeague[e.idLeague ?? ''] ?? e.idLeague ?? 'unknown'));
  }
}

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

/**
 * Leagues the team picker offers to browse, by TheSportsDB league ID. `names` are TheSportsDB's own
 * league names: paid keys no longer answer lookup_all_teams.php, so teams are listed by league name.
 * "National teams" gathers the senior national sides, which TheSportsDB files under World Cup leagues.
 */
export const BROWSE_LEAGUES: { id: string; name: string; sport: string; names: string[] }[] = [
  { id: '4429', name: 'National teams', sport: 'Soccer', names: ['FIFA World Cup', 'World Cup Qualifying UEFA', 'World Cup Qualifying CONMEBOL', 'World Cup Qualifying CONCACAF', 'World Cup Qualifying AFC', 'World Cup Qualifying CAF'] },
  { id: '4328', name: 'Premier League', sport: 'Soccer', names: ['English Premier League'] },
  { id: '4480', name: 'Champions League', sport: 'Soccer', names: ['UEFA Champions League'] },
  { id: '4335', name: 'La Liga', sport: 'Soccer', names: ['Spanish La Liga'] },
  { id: '4332', name: 'Serie A', sport: 'Soccer', names: ['Italian Serie A'] },
  { id: '4331', name: 'Bundesliga', sport: 'Soccer', names: ['German Bundesliga'] },
  { id: '4334', name: 'Ligue 1', sport: 'Soccer', names: ['French Ligue 1'] },
  { id: '4336', name: 'Greek Super League', sport: 'Soccer', names: ['Greek Super League 1'] },
  { id: '4337', name: 'Eredivisie', sport: 'Soccer', names: ['Dutch Eredivisie'] },
  { id: '4344', name: 'Primeira Liga', sport: 'Soccer', names: ['Portuguese Primeira Liga'] },
  { id: '4339', name: 'Turkish Super Lig', sport: 'Soccer', names: ['Turkish Super Lig'] },
  { id: '4338', name: 'Belgian Pro League', sport: 'Soccer', names: ['Belgian Pro League'] },
  { id: '4330', name: 'Scottish Premiership', sport: 'Soccer', names: ['Scottish Premier League'] },
  { id: '4329', name: 'Championship', sport: 'Soccer', names: ['English League Championship'] },
  { id: '4351', name: 'Brasileirão', sport: 'Soccer', names: ['Brazilian Serie A'] },
  { id: '4406', name: 'Argentine Primera', sport: 'Soccer', names: ['Argentinian Primera Division'] },
  { id: '4350', name: 'Liga MX', sport: 'Soccer', names: ['Mexican Primera League'] },
  { id: '4668', name: 'Saudi Pro League', sport: 'Soccer', names: ['Saudi-Arabian Pro League'] },
  { id: '4346', name: 'MLS', sport: 'Soccer', names: ['American Major League Soccer'] },
  { id: '4391', name: 'NFL', sport: 'American Football', names: ['NFL'] },
  { id: '4387', name: 'NBA', sport: 'Basketball', names: ['NBA'] },
  { id: '4424', name: 'MLB', sport: 'Baseball', names: ['MLB'] },
  { id: '4380', name: 'NHL', sport: 'Ice Hockey', names: ['NHL'] },
];

/** Other names people type for national teams, mapped to TheSportsDB's name. */
const TEAM_ALIASES: Record<string, string> = {
  'united states': 'USA',
  'us': 'USA',
  'usmnt': 'USA',
  'america': 'USA',
  'team usa': 'USA',
  'holland': 'Netherlands',
  'the netherlands': 'Netherlands',
  'korea': 'South Korea',
  'korea republic': 'South Korea',
  'turkiye': 'Turkey',
  'czechia': 'Czech Republic',
  'ireland': 'Republic of Ireland',
  "cote d'ivoire": 'Ivory Coast',
  'cote divoire': 'Ivory Coast',
  'uae': 'United Arab Emirates',
  'bosnia': 'Bosnia and Herzegovina',
};

/**
 * What to send to TheSportsDB for a typed search: drops words like "national team" or "soccer"
 * that are not part of a team's name, and swaps in TheSportsDB's name for common aliases.
 */
export function searchTerms(query: string): string[] {
  const plain = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/\b(men'?s|mens|women'?s|national(\s+(soccer|football))?(\s+team)?|soccer|football|team|nt)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = plain.length >= 2 ? plain : query.trim();
  const alias = TEAM_ALIASES[base.toLowerCase()] ?? TEAM_ALIASES[query.trim().toLowerCase()];
  return [...new Set([alias, base].filter((t): t is string => !!t && t.length >= 2))];
}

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

const namesOf = (t: SdbTeam) => [t.strTeam, t.strTeamShort ?? '', ...(t.strAlternate ?? '').split(',')].map(looseName).filter((n) => n.length > 0);

/** 0 for an exact name, 1 for a name that starts with the search, 2 for one that contains it, -1 for no match. */
function matchRank(t: SdbTeam, qs: string[]): number {
  let best = -1;
  for (const name of namesOf(t)) {
    for (const q of qs) {
      const r = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : -1;
      if (r >= 0 && (best < 0 || r < best)) best = r;
    }
  }
  return best;
}

/** Youth, reserve and women's sides sort after the senior team of the same name. */
const isSideTeam = (t: SdbTeam) => /\b(u\d\d|youth|juvenil|women|femen|feminin|reserves|ii|b)\b/i.test(t.strTeam);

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

  /**
   * Every team in one browse league. Paid keys answer search_all_teams.php by league name (and
   * no longer answer lookup_all_teams.php); the free key's lookup is the last resort.
   */
  private async leagueTeams(leagueId: string): Promise<SdbTeam[]> {
    const names = BROWSE_LEAGUES.find((l) => l.id === leagueId)?.names ?? [];
    const lists = await Promise.all(
      names.map((n) =>
        (this.get(`search_all_teams.php?l=${encodeURIComponent(n)}`) as Promise<{ teams?: SdbTeam[] | null }>)
          .then((d) => d.teams ?? [])
          .catch(() => [] as SdbTeam[]),
      ),
    );
    const seen = new Set<string>();
    const teams = lists.flat().filter((t) => !seen.has(t.idTeam) && seen.add(t.idTeam));
    if (teams.length) return teams;
    const data = (await this.get(`lookup_all_teams.php?id=${leagueId}`)) as { teams?: SdbTeam[] | null };
    return data.teams ?? [];
  }

  /** Every team in the browse leagues, kept for a few hours, so search can match other spellings. */
  private browseTeams(now = Date.now()): Promise<SdbTeam[]> {
    const cached = directories.get(this.key);
    if (cached && now - cached.at <= DIRECTORY_TTL_MS) return cached.teams;
    const teams = Promise.all(BROWSE_LEAGUES.map((l) => this.leagueTeams(l.id).catch(() => [] as SdbTeam[]))).then((lists) => lists.flat());
    directories.set(this.key, { at: now, teams });
    return teams;
  }

  /**
   * TheSportsDB's own search only matches its exact spelling, so the browse leagues are searched
   * too, by name, short name and alternate names, ignoring accents and k/c swaps. Words like
   * "national team" are dropped and aliases like "United States" become TheSportsDB's "USA".
   */
  async searchTeams(query: string): Promise<ProviderTeam[]> {
    if (query.trim().length < 2) return [];
    const terms = searchTerms(query);
    const loose = terms.map(looseName).filter((q) => q.length >= 2);
    if (!loose.length) return [];
    const [direct, browse] = await Promise.all([
      Promise.all(
        terms.map((term) =>
          (this.get(`searchteams.php?t=${encodeURIComponent(term)}`) as Promise<{ teams?: SdbTeam[] | null }>)
            .then((d) => d.teams ?? [])
            .catch(() => [] as SdbTeam[]),
        ),
      ).then((lists) => lists.flat()),
      this.browseTeams(),
    ]);
    // The free key answers every search with Arsenal, so keep only teams that really match.
    const seen = new Set<string>();
    return [...direct, ...browse]
      .map((t, i) => ({ t, i, rank: matchRank(t, loose) }))
      .filter(({ t, rank }) => rank >= 0 && !seen.has(t.idTeam) && seen.add(t.idTeam))
      .sort((a, b) => a.rank - b.rank || Number(isSideTeam(a.t)) - Number(isSideTeam(b.t)) || a.i - b.i)
      .slice(0, 30)
      .map(({ t }) => toTeam(t));
  }

  async teamsInLeague(providerLeagueId: string): Promise<ProviderTeam[]> {
    if (!/^\d{1,8}$/.test(providerLeagueId)) return [];
    const teams = await this.leagueTeams(providerLeagueId);
    return teams.sort((a, b) => a.strTeam.localeCompare(b.strTeam)).map((t) => toTeam(t));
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

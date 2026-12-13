// What a live sports row saves: the sports, leagues and teams it puts first.
// No imports from the rest of the app, so watch.ts can read rows' rules without a loop.

export const LIVE_SPORTS = ['Soccer', 'American Football', 'Basketball', 'Baseball', 'Ice Hockey'] as const;

/** What people call each sport in the app. */
export const SPORT_LABELS: Record<string, string> = {
  Soccer: 'Soccer',
  'American Football': 'Football',
  Basketball: 'Basketball',
  Baseball: 'Baseball',
  'Ice Hockey': 'Hockey',
};

export interface LiveLeague {
  id: string;
  name: string;
  sport: string;
}

/** Keep in step with the server's list (supabase/functions/_shared/liveSports.ts). */
export const LIVE_LEAGUES: LiveLeague[] = [
  { id: 'epl', name: 'Premier League', sport: 'Soccer' },
  { id: 'laliga', name: 'La Liga', sport: 'Soccer' },
  { id: 'seriea', name: 'Serie A', sport: 'Soccer' },
  { id: 'bundesliga', name: 'Bundesliga', sport: 'Soccer' },
  { id: 'ligue1', name: 'Ligue 1', sport: 'Soccer' },
  { id: 'greece', name: 'Greek Super League', sport: 'Soccer' },
  { id: 'eredivisie', name: 'Eredivisie', sport: 'Soccer' },
  { id: 'portugal', name: 'Primeira Liga', sport: 'Soccer' },
  { id: 'scotland', name: 'Scottish Premiership', sport: 'Soccer' },
  { id: 'championship', name: 'EFL Championship', sport: 'Soccer' },
  { id: 'mls', name: 'MLS', sport: 'Soccer' },
  { id: 'ligamx', name: 'Liga MX', sport: 'Soccer' },
  { id: 'ucl', name: 'Champions League', sport: 'Soccer' },
  { id: 'uel', name: 'Europa League', sport: 'Soccer' },
  { id: 'uecl', name: 'Conference League', sport: 'Soccer' },
  { id: 'facup', name: 'FA Cup', sport: 'Soccer' },
  { id: 'nfl', name: 'NFL', sport: 'American Football' },
  { id: 'cfb', name: 'College Football', sport: 'American Football' },
  { id: 'nba', name: 'NBA', sport: 'Basketball' },
  { id: 'wnba', name: 'WNBA', sport: 'Basketball' },
  { id: 'cbb', name: "Men's College Basketball", sport: 'Basketball' },
  { id: 'wcbb', name: "Women's College Basketball", sport: 'Basketball' },
  { id: 'mlb', name: 'MLB', sport: 'Baseball' },
  { id: 'nhl', name: 'NHL', sport: 'Ice Hockey' },
];

export interface RowTeam {
  id: string;
  name: string;
  shortName?: string;
  badgeUrl?: string;
  leagueName?: string;
  sport?: string;
}

/** What a live sports row puts first, saved in the row's rules. */
export interface LiveSportsRules {
  type: 'live-sports';
  sports: string[];
  leagues: string[];
  teams: RowTeam[];
  /** Leave out games that aren't in the picks, instead of listing them after. */
  onlyPicks: boolean;
}

export const emptyRules = (): LiveSportsRules => ({ type: 'live-sports', sports: [], leagues: [], teams: [], onlyPicks: false });

const strings = (v: unknown, max: number) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 80))].slice(0, max) : [];

/** A shelf's rules as a live sports row, or undefined for an ordinary row. */
export function parseRules(raw: unknown): LiveSportsRules | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (r.type !== 'live-sports') return undefined;
  const teams = Array.isArray(r.teams)
    ? r.teams
        .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
        .slice(0, 30)
        .map((t) => ({
          id: t.id as string,
          name: t.name as string,
          shortName: typeof t.shortName === 'string' ? t.shortName : undefined,
          badgeUrl: typeof t.badgeUrl === 'string' ? t.badgeUrl : undefined,
          leagueName: typeof t.leagueName === 'string' ? t.leagueName : undefined,
          sport: typeof t.sport === 'string' ? t.sport : undefined,
        }))
    : [];
  return { type: 'live-sports', sports: strings(r.sports, 10), leagues: strings(r.leagues, 40), teams, onlyPicks: r.onlyPicks === true };
}

/** "Because you picked Olympiacos, NBA and Soccer" */
export function rulesWhy(rules: LiveSportsRules): string {
  const names = [
    ...rules.teams.map((t) => t.shortName || t.name),
    ...rules.leagues.map((id) => LIVE_LEAGUES.find((l) => l.id === id)?.name ?? id),
    ...rules.sports.map((s) => SPORT_LABELS[s] ?? s),
  ];
  if (!names.length) return 'Every game on right now';
  const first = names.slice(0, 3);
  const more = names.length - first.length;
  return `${first.join(', ')}${more > 0 ? ` and ${more} more` : ''} first`;
}

// Live sports rows: a Watch row of games on right now, with the sports,
// leagues and teams the person picked first. Kept free of React so it can be tested.
import { LIVE_LEAGUES, type LiveSportsRules } from './liveRules';
import type { Fixture } from './sportsApi';
import { gameApps } from './sportsWatch';

export * from './liveRules';

/** Folds accents, case, "FC" and k/c swaps, so "Olympiakos FC" matches "Olympiacos". */
export function looseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|afc|cfp|bc|fk|sk|pae|the)\b/g, ' ')
    .replace(/k/g, 'c')
    .replace(/ph/g, 'f')
    .replace(/[^a-z0-9]+/g, '');
}

/** Whether a team name in the game feed is this team, allowing for "Man United" style differences in length. */
export function sameTeam(a: string, b: string): boolean {
  const x = looseName(a);
  const y = looseName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return short.length >= 5 && long.startsWith(short);
}

export interface LiveGame extends Fixture {
  leagueId: string;
  sport: string;
  clock?: string;
  broadcasts: string[];
}

/** The leagues to fetch: all of them, or with Only my picks, those picked and the picked sports' leagues. Teams can be in any league, so they need every one of their sport's. */
export function leaguesToFetch(rules: LiveSportsRules): string[] {
  if (!rules.onlyPicks) return LIVE_LEAGUES.map((l) => l.id);
  const sports = new Set([...rules.sports, ...rules.teams.map((t) => t.sport ?? '')]);
  const ids = LIVE_LEAGUES.filter((l) => rules.leagues.includes(l.id) || sports.has(l.sport)).map((l) => l.id);
  return ids.length ? ids : LIVE_LEAGUES.map((l) => l.id);
}

export type LiveTier = 'team' | 'league' | 'sport' | 'other';

/** Why a game is where it is in the row. */
export function tierOf(game: LiveGame, rules: LiveSportsRules): LiveTier {
  if (rules.teams.some((t) => sameTeam(t.name, game.homeTeamName) || sameTeam(t.name, game.awayTeamName))) return 'team';
  if (rules.leagues.includes(game.leagueId)) return 'league';
  if (rules.sports.includes(game.sport)) return 'sport';
  return 'other';
}

const TIER_ORDER: LiveTier[] = ['team', 'league', 'sport', 'other'];

export interface RankedGame {
  game: LiveGame;
  tier: LiveTier;
  /** Our app ids that have it, and which of those the person has. */
  apps: string[];
  myApps: string[];
}

/**
 * The row: games on now before games starting soon; within each, your teams,
 * then your leagues (in the order you picked them), then your sports, then
 * the rest. With `onlyMyApps`, it leaves out games known to be on apps you don't have, unless your team is playing.
 */
export function rankGames(
  games: { live: LiveGame[]; soon: LiveGame[] },
  rules: LiveSportsRules,
  myServices: string[],
  onlyMyApps: boolean,
): RankedGame[] {
  const seen = new Set<string>();
  const rank = (list: LiveGame[]) =>
    list
      .filter((g) => !seen.has(g.externalId) && !!seen.add(g.externalId))
      .map((game) => {
        const { ids, mine } = gameApps(game, myServices);
        return { game, tier: tierOf(game, rules), apps: ids, myApps: mine };
      })
      .filter((r) => !(rules.onlyPicks && r.tier === 'other'))
      // Your teams' games stay even when they're on no app you have: you'll want to find them.
      // So do games from your picks that the feed has no app for: they may well be on one of yours.
      .filter((r) => !onlyMyApps || r.myApps.length > 0 || r.tier === 'team' || (r.apps.length === 0 && r.tier !== 'other'))
      .map((r, i) => ({ r, i }))
      .sort((a, b) => {
        const tier = TIER_ORDER.indexOf(a.r.tier) - TIER_ORDER.indexOf(b.r.tier);
        if (tier) return tier;
        if (a.r.tier === 'league') return rules.leagues.indexOf(a.r.game.leagueId) - rules.leagues.indexOf(b.r.game.leagueId) || a.i - b.i;
        return a.i - b.i;
      })
      .map(({ r }) => r);
  return [...rank(games.live), ...rank(games.soon)];
}


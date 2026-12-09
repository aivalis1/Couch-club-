import { SERVICES, type Service } from './watch';

/**
 * Where each league's games stream in the US this season, most games first.
 * Which service has a given game changes week to week and the sports data has no
 * broadcaster per game, so a game offers its league's services, yours first.
 */
const LEAGUE_SERVICES: [match: RegExp, services: string[]][] = [
  [/\bnfl\b/i, ['paramount', 'peacock', 'foxone', 'espn', 'prime', 'netflix', 'youtubetv', 'nflplus']],
  [/\bnba\b/i, ['espn', 'peacock', 'prime', 'nbaleaguepass']],
  [/\bmlb\b/i, ['mlbtv', 'espn', 'peacock', 'foxone', 'netflix']],
  [/\bnhl\b/i, ['espn', 'max', 'hulu']],
  [/premier league/i, ['peacock', 'usa']],
  [/la liga/i, ['espn']],
  [/serie a/i, ['paramount']],
  [/bundesliga/i, ['usa', 'peacock']],
  [/ligue 1/i, ['bein', 'fubo', 'sling']],
  [/eredivisie/i, ['espn']],
  [/scottish/i, ['paramount']],
  [/major league soccer|\bmls\b/i, ['apple']],
  // Cups and European competitions.
  [/champions league|europa league|conference league|uefa/i, ['paramount']],
  [/fa cup/i, ['espn']],
  [/efl cup|carabao|league cup/i, ['paramount']],
  [/copa del rey/i, ['espn']],
];

export function leagueServices(leagueName: string | undefined): Service[] {
  const ids = LEAGUE_SERVICES.find(([re]) => leagueName && re.test(leagueName))?.[1] ?? [];
  return ids.map((id) => SERVICES.find((s) => s.id === id)).filter((s): s is Service => !!s);
}

/** A game's services with the ones the person has first; each says whether it's theirs. */
export function gameServices(leagueName: string | undefined, myServices: string[]): { service: Service; mine: boolean }[] {
  const all = leagueServices(leagueName).map((service) => ({ service, mine: myServices.includes(service.id) }));
  return [...all.filter((s) => s.mine), ...all.filter((s) => !s.mine)];
}

/** The service's app first, then its site; services with a search look up the home team. */
export function serviceUrls(service: Service, team: string): string[] {
  const q = encodeURIComponent(team.trim());
  return [service.app, service.search].filter((u): u is string => !!u).map((u) => u.replace('{q}', q));
}

/** A web search that finds this game's broadcaster when the league isn't one we know. */
export function gameSearchUrl(home: string, away: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`where to watch ${home} vs ${away} live`)}`;
}

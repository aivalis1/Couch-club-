import { SERVICES, phoneServiceLinks, type Service } from './watch';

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

/** The service's app first, then its site; services with a search look up the home team. Fubo, Sling and others with only a home page open their app. */
export function serviceUrls(service: Service, team: string): string[] {
  return phoneServiceLinks(service, encodeURIComponent(team.trim()));
}

/** A web search that finds this game's broadcaster when the league isn't one we know. */
export function gameSearchUrl(home: string, away: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`where to watch ${home} vs ${away} live`)}`;
}

// ---------- Which of your apps has a game, from the channels it's on ----------

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, '');

// Live TV apps carry most national channels; these are the channel groups each one has.
const ESPN_TV = ['espn', 'espn2', 'espnu', 'espnews', 'espndeportes', 'secn', 'secnetwork', 'accn', 'accnetwork', 'abc'];
const FOX_TV = ['fox', 'fs1', 'fs2', 'foxdeportes', 'btn', 'bigtennetwork'];
const TURNER_TV = ['tnt', 'tbs', 'trutv', 'tntsports'];
const NBC_TV = ['nbc', 'usanet', 'usanetwork', 'usa', 'cnbc', 'telemundo', 'universo'];
const LEAGUE_TV = ['nflnet', 'nflnetwork', 'nbatv', 'mlbnetwork', 'mlbn', 'nhlnetwork', 'nhlnet', 'cbssn', 'cbssportsnetwork'];
const LIVE_TV: Record<string, string[]> = {
  youtubetv: [...ESPN_TV, ...FOX_TV, ...TURNER_TV, ...NBC_TV, ...LEAGUE_TV, 'cbs', 'cw'],
  fubo: [...ESPN_TV, ...FOX_TV, ...NBC_TV, ...LEAGUE_TV, 'cbs', 'cw', 'beinsports', 'bein'],
  sling: [...ESPN_TV.filter((c) => c !== 'abc'), ...TURNER_TV, 'fs1', 'usanet', 'usanetwork', 'nflnet', 'nflnetwork', 'nbatv'],
};

/** Channel or app names as the sports feed writes them, and the apps that stream them. */
const BROADCAST_APPS: [names: string[], services: string[]][] = [
  [['peacock', 'nbc', 'telemundo'], ['peacock']],
  [['usanet', 'usanetwork', 'usa'], ['usa']],
  [['espn', 'espn2', 'espnu', 'espnews', 'espn+', 'espnplus', 'espndeportes', 'abc', 'secn', 'secn+', 'secnetwork', 'accn', 'accnx', 'accnetwork', 'longhornnetwork'], ['espn']],
  [['fox', 'fs1', 'fs2', 'foxdeportes', 'btn', 'bigtennetwork', 'foxone'], ['foxone']],
  [['cbs', 'paramount+', 'paramountplus'], ['paramount']],
  [['tnt', 'tbs', 'trutv', 'tntsports', 'max', 'hbomax'], ['max']],
  [['primevideo', 'primevideolocal', 'prime', 'amazonprimevideo'], ['prime']],
  [['appletv', 'appletv+', 'mlsseasonpass'], ['apple']],
  [['netflix'], ['netflix']],
  [['youtube'], ['youtube']],
  [['nflnet', 'nflnetwork', 'nfl+', 'nflplus'], ['nflplus']],
  [['nbatv', 'nbaleaguepass'], ['nbaleaguepass']],
  [['mlbtv', 'mlb.tv', 'mlbnetwork', 'mlbn'], ['mlbtv']],
  [['beinsports', 'bein'], ['bein']],
  [['fubo', 'fubosports'], ['fubo']],
];

const OUT_OF_MARKET: [RegExp, string[]][] = [
  [/^nba$/i, ['nbaleaguepass']],
  [/^mlb$/i, ['mlbtv']],
  [/^nhl$/i, ['espn']],
];

/** The apps that stream a channel ESPN lists for a game; DAZN's regional feeds ("DAZN (YES)") count as DAZN. */
export function broadcastServices(name: string): string[] {
  const n = squash(name);
  if (!n) return [];
  if (n.startsWith('dazn')) return ['dazn'];
  const direct = BROADCAST_APPS.filter(([names]) => names.includes(n)).flatMap(([, ids]) => ids);
  const bundles = Object.entries(LIVE_TV).filter(([, channels]) => channels.includes(n)).map(([id]) => id);
  return [...new Set([...direct, ...bundles])];
}

/**
 * Where a game is on, as our app ids: from its channels when the feed lists
 * them, otherwise where its league usually streams. `named` is the channel
 * names to show, like "Peacock · USA Net".
 */
export function gameApps(game: { broadcasts?: string[]; leagueName?: string }, myServices: string[]): { ids: string[]; mine: string[]; named: string[] } {
  const named = game.broadcasts ?? [];
  const fromChannels = [...new Set(named.flatMap(broadcastServices))];
  // Only local channels listed: out-of-market packages still carry it.
  const outOfMarket = OUT_OF_MARKET.find(([re]) => game.leagueName && re.test(game.leagueName))?.[1] ?? [];
  const ids = !named.length ? leagueServices(game.leagueName).map((s) => s.id) : fromChannels.length ? fromChannels : outOfMarket;
  return { ids, mine: ids.filter((id) => myServices.includes(id)), named };
}

/** A game's apps, yours first: from its channels when the feed lists them, otherwise from its league. */
export function gameServiceOptions(game: { broadcasts?: string[]; leagueName?: string }, myServices: string[]): { service: Service; mine: boolean }[] {
  if (!game.broadcasts?.length) return gameServices(game.leagueName, myServices);
  const { ids } = gameApps(game, myServices);
  const all = ids
    .map((id) => SERVICES.find((s) => s.id === id))
    .filter((s): s is Service => !!s)
    .map((service) => ({ service, mine: myServices.includes(service.id) }));
  return [...all.filter((s) => s.mine), ...all.filter((s) => !s.mine)];
}

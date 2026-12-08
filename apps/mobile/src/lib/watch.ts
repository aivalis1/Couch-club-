import type { BoardTitle, Category } from './board';
import { posterUrl, type SearchResult } from './catalog';

/** A show or film as TMDB knows it: enough to open it, save it or get picks from it. */
export type TitleRef = Pick<SearchResult, 'kind' | 'externalId'>;

/** A title shown on the Watch tab: a TMDB pick, or one already in the catalog. */
export interface PickTitle extends TitleRef {
  name: string;
  year?: number;
  posterPath?: string;
  backdropPath?: string;
  overview?: string;
}

export const refKey = (t: TitleRef) => `${t.kind}:${t.externalId}`;

export function fromSearchResult(r: SearchResult): PickTitle {
  return {
    kind: r.kind,
    externalId: r.externalId,
    name: r.name,
    year: r.year,
    posterPath: r.posterPath,
    backdropPath: r.backdropPath,
    overview: r.overview,
  };
}

/** A catalog title as a pick; undefined for titles that did not come from TMDB. */
export function fromBoardTitle(t: BoardTitle): PickTitle | undefined {
  if (!t.externalId || t.kind === 'sport') return undefined;
  return { kind: t.kind, externalId: t.externalId, name: t.name, year: t.year, posterPath: t.posterPath, backdropPath: t.backdropPath };
}

/** One row on the Watch tab: the shelf, the titles it learns from, and its chip. */
export interface WatchRow {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  seeds: PickTitle[];
}

/** Every shelf becomes a row, in category then shelf order. */
export function toWatchRows(categories: Category[]): WatchRow[] {
  return [...categories]
    .sort((a, b) => a.position - b.position)
    .flatMap((c) =>
      [...c.shelves]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({
          id: s.id,
          name: s.name,
          categoryId: c.id,
          categoryName: c.name,
          seeds: s.items.map(fromBoardTitle).filter((t): t is PickTitle => !!t),
        })),
    );
}

/** "Because you loved The World at War, Band of Brothers and 2 more" */
export function rowWhy(seeds: Pick<PickTitle, 'name'>[]): string {
  if (!seeds.length) return 'Tell this row what you loved to get picks';
  const names = seeds.slice(0, 2).map((s) => s.name);
  const more = seeds.length - names.length;
  if (more > 0) return `Because you loved ${names.join(', ')} and ${more} more`;
  return `Because you loved ${names.join(' and ')}`;
}

export const backdropUrl = (path?: string) =>
  path ? `https://image.tmdb.org/t/p/w780${path.startsWith('/') ? '' : '/'}${path}` : undefined;

export const pickPoster = (t: Pick<PickTitle, 'posterPath'>, size: 'w185' | 'w342' | 'w500' = 'w342') => posterUrl(t.posterPath, size);

// Streaming services. TMDB (through JustWatch) names them in several ways,
// so each service lists the name starts that count as it.
export interface Service {
  id: string;
  name: string;
  matches: string[];
  /** The service's own search page for a title name ({q}), or its home page when it has no search link. Most open the service's app when it's installed. */
  search?: string;
  /** The app's own link, tried first, for apps whose web links don't open the app. */
  app?: string;
}

export const SERVICES: Service[] = [
  { id: 'netflix', name: 'Netflix', matches: ['netflix'], app: 'nflx://www.netflix.com/search?q={q}', search: 'https://www.netflix.com/search?q={q}' },
  { id: 'prime', name: 'Prime Video', matches: ['amazonprimevideo', 'primevideo', 'amazonvideo'], search: 'https://www.primevideo.com/search?phrase={q}' },
  { id: 'disney', name: 'Disney+', matches: ['disneyplus', 'disney+'], search: 'https://www.disneyplus.com/search?q={q}' },
  { id: 'max', name: 'Max', matches: ['max', 'hbomax'], search: 'https://play.hbomax.com/search?q={q}' },
  { id: 'hulu', name: 'Hulu', matches: ['hulu'], search: 'https://www.hulu.com/search?q={q}' },
  { id: 'apple', name: 'Apple TV', matches: ['appletvplus', 'appletv+', 'appletv'], search: 'https://tv.apple.com/search?term={q}' },
  { id: 'peacock', name: 'Peacock', matches: ['peacock'], search: 'https://www.peacocktv.com/search?q={q}' },
  { id: 'paramount', name: 'Paramount+', matches: ['paramountplus', 'paramount+'], search: 'https://www.paramountplus.com/search/?q={q}' },
  { id: 'youtube', name: 'YouTube', matches: ['youtube'], search: 'https://www.youtube.com/results?search_query={q}' },
  { id: 'espn', name: 'ESPN', matches: ['espnplus', 'espn+', 'espn'], app: 'sportscenter://', search: 'https://www.espn.com/watch/' },
  { id: 'starz', name: 'Starz', matches: ['starz'], search: 'https://www.starz.com/' },
  { id: 'mgm', name: 'MGM+', matches: ['mgmplus', 'mgm+'], search: 'https://www.mgmplus.com/' },
  { id: 'amc', name: 'AMC+', matches: ['amcplus', 'amc+'], search: 'https://www.amcplus.com/' },
  { id: 'britbox', name: 'BritBox', matches: ['britbox'], search: 'https://www.britbox.com/' },
  { id: 'crunchyroll', name: 'Crunchyroll', matches: ['crunchyroll'], search: 'https://www.crunchyroll.com/search?q={q}' },
  { id: 'tubi', name: 'Tubi', matches: ['tubi'], search: 'https://tubitv.com/search/{q}' },
  { id: 'pluto', name: 'Pluto TV', matches: ['plutotv'], search: 'https://pluto.tv/' },
  { id: 'fubo', name: 'Fubo', matches: ['fubotv', 'fubo'], search: 'https://www.fubo.tv/' },
  { id: 'sling', name: 'Sling TV', matches: ['slingtv'], search: 'https://www.sling.com/' },
  { id: 'dazn', name: 'DAZN', matches: ['dazn'], search: 'https://www.dazn.com/' },
  // Live sports. Listed so people can tick them as theirs and games can point at them.
  { id: 'foxone', name: 'Fox One', matches: ['foxone'], search: 'https://www.foxone.com/' },
  { id: 'youtubetv', name: 'YouTube TV', matches: ['youtubetv'], search: 'https://tv.youtube.com/' },
  { id: 'nflplus', name: 'NFL+', matches: ['nfl+', 'nflplus'], search: 'https://www.nfl.com/plus/' },
  { id: 'nbaleaguepass', name: 'NBA League Pass', matches: ['nbaleaguepass'], search: 'https://www.nba.com/watch/league-pass-stream' },
  { id: 'mlbtv', name: 'MLB.TV', matches: ['mlbtv', 'mlb.tv'], search: 'https://www.mlb.com/live-stream-games' },
  { id: 'bein', name: 'beIN Sports', matches: ['beinsports', 'bein'], search: 'https://www.beinsports.com/us/' },
  { id: 'usa', name: 'USA Network', matches: ['usanetwork'], search: 'https://www.usanetwork.com/' },
];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, '');

/** Which of our services a provider name is, if any. "Max Amazon Channel" counts as Max. */
export function serviceFor(providerName: string): Service | undefined {
  const name = squash(providerName);
  return SERVICES.find((s) => s.matches.some((m) => name === m || name.startsWith(m)));
}

export interface Offer {
  service: string;
  offer: 'subscription' | 'free' | 'ads' | 'rent' | 'buy';
}

export interface WatchOption {
  label: string;
  /** True when it plays on a service the person has. */
  mine: boolean;
  /** The service it streams on, when we know it. */
  serviceId?: string;
  /** The provider's name as TMDB gives it, for services we have no link for. */
  provider?: string;
}

/**
 * The best way to watch, for the big button: a service the person has first,
 * then anything free, then any subscription, then rent or buy.
 */
export function bestWatchOption(offers: Offer[], myServices: string[]): WatchOption | undefined {
  const streaming = offers.filter((o) => o.offer === 'subscription' || o.offer === 'free' || o.offer === 'ads');
  const mine = streaming.find((o) => {
    const s = serviceFor(o.service);
    return s && myServices.includes(s.id);
  });
  if (mine) return withService({ label: `Watch on ${serviceFor(mine.service)!.name}`, mine: true }, mine);
  const free = streaming.find((o) => o.offer !== 'subscription');
  if (free) return withService({ label: `Free on ${serviceFor(free.service)?.name ?? free.service}`, mine: false }, free);
  const sub = streaming[0];
  if (sub) return withService({ label: `On ${serviceFor(sub.service)?.name ?? sub.service}`, mine: false }, sub);
  if (offers.some((o) => o.offer === 'rent' || o.offer === 'buy')) return { label: 'Rent or buy', mine: false };
  return undefined;
}

function withService(option: WatchOption, offer: Offer): WatchOption {
  const service = serviceFor(offer.service);
  return service ? { ...option, serviceId: service.id, provider: offer.service } : { ...option, provider: offer.service };
}

/**
 * Where the Watch button goes, best first: the streaming app on that title's name, then the
 * service's own site. For a service we have no link for, a web search for the title on that
 * service, whose top results are the service's own page. Never TMDB: it only lists services.
 */
export function watchUrls(option: WatchOption | undefined, titleName: string, _fallback?: string): string[] {
  if (!option) return [];
  const service = SERVICES.find((s) => s.id === option.serviceId);
  const name = titleName.trim();
  const q = encodeURIComponent(name);
  if (!q) return [];
  const urls = service ? [service.app, service.search].filter((u): u is string => !!u).map((u) => u.replace('{q}', q)) : [];
  if (!urls.some((u) => /^https?:/i.test(u))) {
    const where = service?.name ?? option.provider;
    urls.push(`https://www.google.com/search?q=${encodeURIComponent(where ? `watch ${name} on ${where}` : `watch ${name}`)}`);
  }
  return urls;
}

/** Service names for "Also on", without repeats, in the order TMDB gives them. */
export function serviceNames(offers: Offer[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const o of offers) {
    if (o.offer === 'rent' || o.offer === 'buy') continue;
    const name = serviceFor(o.service)?.name ?? o.service;
    if (!seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

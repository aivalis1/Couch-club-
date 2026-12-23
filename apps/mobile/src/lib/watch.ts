import type { BoardTitle, Category } from './board';
import { posterUrl, type SearchResult } from './catalog';
import { parseRules, type LiveSportsRules } from './liveRules';

/** A show or film as TMDB knows it: enough to open it, save it or get picks from it. */
export type TitleRef = Pick<SearchResult, 'kind' | 'externalId'>;

/** A title shown on the Watch tab: a TMDB pick, or one already in the catalog. */
export interface PickTitle extends TitleRef {
  name: string;
  year?: number;
  /** When it came out, as YYYY-MM-DD, on picks from the server. */
  releaseDate?: string;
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
    ...(r.releaseDate ? { releaseDate: r.releaseDate } : {}),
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
  /** Set when this is a live sports row: games on now instead of picks. */
  live?: LiveSportsRules;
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
          ...(parseRules(s.rules) ? { live: parseRules(s.rules) } : {}),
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

export const backdropUrl = (path?: string, size: 'w780' | 'w1280' = 'w780') =>
  path ? `https://image.tmdb.org/t/p/${size}${path.startsWith('/') ? '' : '/'}${path}` : undefined;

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

/**
 * Links that at least open each app on a TV: tried last on an Apple TV, which
 * has no web browser, so a web link only works when the app claims it, and
 * first on a Fire TV or Google TV, whose browser would take the web link. Several
 * guesses where the app has had more than one; the first that opens wins.
 */
export const TV_APP_LINKS: Record<string, string[]> = {
  netflix: ['nflx://'],
  prime: ['aiv://', 'primevideo://'],
  disney: ['disneyplus://'],
  max: ['wbdstreaming://', 'hbomax://', 'max://'],
  hulu: ['hulu://'],
  apple: ['videos://', 'com.apple.tv://'],
  peacock: ['peacock://', 'peacocktv://'],
  paramount: ['pplus://', 'cbsaa://', 'paramountplus://'],
  youtube: ['youtube://'],
  espn: ['sportscenter://'],
  starz: ['starz://'],
  mgm: ['mgmplus://', 'epix://'],
  amc: ['AMCTVOSAPP://', 'amcplus://'],
  britbox: ['britbox://'],
  crunchyroll: ['crunchyroll://'],
  tubi: ['tubitv://', 'tubi://'],
  pluto: ['plutotv://'],
  fubo: ['fubotv://'],
  sling: ['slingtv://', 'sling://'],
  dazn: ['dazn://'],
  youtubetv: ['youtubetv://'],
};

/**
 * The links that open a service on a phone, best first. When the service's web
 * link is only its home page (Fubo, Sling, DAZN...), it opens the website's
 * sign-up page instead of the app, so the app's own links go first there and
 * the website is the fallback for people without the app.
 */
export function phoneServiceLinks(service: Service, q: string): string[] {
  const homeOnly = !service.search?.includes('{q}');
  const appLinks = homeOnly ? (TV_APP_LINKS[service.id] ?? []) : [];
  const urls = [service.app, ...appLinks, service.search].filter((u): u is string => !!u).map((u) => u.replace('{q}', q));
  return [...new Set(urls)];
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
  // Greek TV. ERTFLIX is free and works abroad; the others mostly stream inside Greece.
  { id: 'ertflix', name: 'ERTFLIX', matches: ['ertflix'], search: 'https://www.ertflix.gr/' },
  { id: 'ant1', name: 'ANT1+', matches: ['ant1'], search: 'https://www.ant1plus.gr/' },
  { id: 'megaplay', name: 'Mega Play', matches: ['megaplay', 'megatv', 'megachannel'], search: 'https://www.megatv.com/' },
  { id: 'alpha', name: 'Alpha', matches: ['alphatv', 'alpha'], search: 'https://www.alphatv.gr/' },
  { id: 'skai', name: 'SKAI', matches: ['skai'], search: 'https://www.skaitv.gr/' },
  { id: 'opentv', name: 'OPEN', matches: ['opentv', 'openbeyond', 'open'], search: 'https://www.tvopen.gr/' },
  { id: 'startv', name: 'Star', matches: ['starchannel', 'startv'], search: 'https://www.star.gr/' },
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
  /** Where the offer is, like "US" or "GR". Shows made in Greece also list where they stream in Greece. */
  country?: string;
}

const COUNTRY_NAMES: Record<string, string> = { GR: 'Greece' };
const countryName = (code: string) => COUNTRY_NAMES[code.toUpperCase()] ?? code.toUpperCase();

export interface WatchOption {
  label: string;
  /** True when it plays on a service the person has. */
  mine: boolean;
  /** The service it streams on, when we know it. */
  serviceId?: string;
  /** The provider's name as TMDB gives it, for services we have no link for. */
  provider?: string;
  /** Set when it only streams in another country, like "Greece": it may not play where the person is. */
  abroad?: string;
}

/**
 * The best way to watch, for the big button: a service the person has first,
 * then anything free (YouTube last), then any subscription, then rent or buy.
 */
export function bestWatchOption(offers: Offer[], myServices: string[], country?: string): WatchOption | undefined {
  const streams = (o: Offer) => o.offer === 'subscription' || o.offer === 'free' || o.offer === 'ads';
  const isHome = (o: Offer) => !country || !o.country || o.country.toUpperCase() === country.toUpperCase();
  const isMine = (o: Offer) => {
    const s = serviceFor(o.service);
    return !!s && myServices.includes(s.id);
  };
  // Your own services first, with YouTube after the others (its free listings are often partial).
  const yours = offers.filter((o) => streams(o) && isMine(o));
  const mine = yours.find((o) => serviceFor(o.service)?.id !== 'youtube') ?? yours[0];
  if (mine) return withService({ label: `Watch on ${serviceFor(mine.service)!.name}`, mine: true }, mine);
  const home = offers.filter(isHome);
  const best = pickStreaming(home.filter(streams));
  if (best) return best;
  if (home.some((o) => o.offer === 'rent' || o.offer === 'buy')) return { label: 'Rent or buy', mine: false };
  // Nothing here: a show made in Greece may still stream in Greece.
  const away = offers.filter((o) => !isHome(o) && streams(o));
  const abroad = pickStreaming(away);
  if (!abroad) return undefined;
  const where = countryName(away.find((o) => o.service === abroad.provider)?.country ?? away[0].country ?? '');
  return { ...abroad, label: `${abroad.label} in ${where}`, abroad: where };
}

function pickStreaming(streaming: Offer[]): WatchOption | undefined {
  // Free YouTube listings are often clips or a few episodes, so a real
  // streaming service comes first and YouTube only when nothing else has it.
  const youtube = (o: Offer) => serviceFor(o.service)?.id === 'youtube';
  const ranked = [...streaming.filter((o) => !youtube(o)), ...streaming.filter(youtube)];
  const free = ranked.find((o) => o.offer !== 'subscription' && !youtube(o));
  if (free) return withService({ label: `Free on ${serviceFor(free.service)?.name ?? free.service}`, mine: false }, free);
  const first = ranked[0];
  if (first) return withService({ label: `${first.offer === 'subscription' ? 'On' : 'Free on'} ${serviceFor(first.service)?.name ?? first.service}`, mine: false }, first);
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
export function watchUrls(option: WatchOption | undefined, titleName: string, _fallback?: string, tv: boolean | 'android' = false): string[] {
  if (!option) return [];
  const service = SERVICES.find((s) => s.id === option.serviceId);
  const name = titleName.trim();
  const q = encodeURIComponent(name);
  if (!q) return [];
  const fill = (u: string | undefined) => u?.replace('{q}', q);
  const appLinks = service ? (TV_APP_LINKS[service.id] ?? []) : [];
  const urls =
    tv === 'android' && service
      ? // A Fire TV or Google TV opens web links in its browser when no app
        // claims them, so the app's own links go first there.
        [fill(service.app), ...appLinks.filter((u) => u !== service.app), fill(service.search)].filter((u): u is string => !!u)
      : service
        ? phoneServiceLinks(service, q)
        : [];
  // On an Apple TV, the app's own links come last so the app opens even when its web link doesn't.
  if (tv === true && service) urls.push(...appLinks.filter((u) => !urls.includes(u)));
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

/**
 * Every streaming service a title is on where the person is, best first (the
 * same order as the big button), one per service. For "Also open in" buttons.
 */
export function watchOptions(offers: Offer[], myServices: string[], country?: string): WatchOption[] {
  const out: WatchOption[] = [];
  const seen = new Set<string>();
  let rest = offers;
  for (;;) {
    const best = bestWatchOption(rest, myServices, country);
    if (!best || best.abroad || !best.provider) break;
    const key = best.serviceId ?? best.provider;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(best);
    }
    rest = rest.filter((o) => (serviceFor(o.service)?.id ?? o.service) !== key);
  }
  return out;
}

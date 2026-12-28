import {
  type AvailabilityProvider,
  type DiscoveryProvider,
  type Keyword,
  type FetchFn,
  getJson,
  ProviderError,
  type MetadataProvider,
  type OfferType,
  type ProviderOffer,
  type ProviderTitle,
  type TitleDetails,
  type TitleKind,
} from './types.ts';
import type { DecideFilter } from '../decide.ts';
import type { DiscoverFilter } from '../moods.ts';

// TMDB API v3. Free for non-commercial use with attribution; a commercial
// license is required before Couch Club charges money.
// Watch-provider data comes from JustWatch and must be credited to them.

const BASE = 'https://api.themoviedb.org/3';
const path = (kind: TitleKind) => (kind === 'movie' ? 'movie' : 'tv');

interface TmdbResult {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: { id?: number; name: string }[];
  genre_ids?: number[];
  runtime?: number;
  episode_run_time?: number[];
  popularity?: number;
  origin_country?: string[];
  original_language?: string;
  networks?: { name: string }[];
}

function yearOf(date?: string): number | undefined {
  const y = date ? Number(date.slice(0, 4)) : NaN;
  return Number.isFinite(y) && y > 0 ? y : undefined;
}

export function normalizeTmdbTitle(r: TmdbResult, kind: TitleKind): ProviderTitle {
  const released = kind === 'movie' ? r.release_date : r.first_air_date;
  return {
    provider: 'tmdb',
    externalId: String(r.id),
    kind,
    name: (kind === 'movie' ? r.title : r.name) ?? r.name ?? r.title ?? '',
    year: yearOf(released),
    releaseDate: released && /^\d{4}-\d{2}-\d{2}$/.test(released) ? released : undefined,
    overview: r.overview || undefined,
    posterPath: r.poster_path ?? undefined,
    backdropPath: r.backdrop_path ?? undefined,
    genres: (r.genres ?? []).map((g) => g.name),
    genreIds: r.genre_ids ?? (r.genres ?? []).flatMap((g) => (typeof g.id === 'number' ? [g.id] : [])),
    language: r.original_language,
    runtimeMinutes: r.runtime ?? r.episode_run_time?.[0],
    popularity: r.popularity ?? 0,
  };
}

// Trending shows are for finding a new series: only shows that started in
// the last two years, and no news, talk, reality, soaps or documentary series
// (60 Minutes, late-night shows, daily dramas).
export const NEW_SERIES_DAYS = 730;
export const NOT_A_SERIES_GENRES = [10763, 10767, 10764, 10766, 99]; // News, Talk, Reality, Soap, Documentary
const DAY_MS = 24 * 60 * 60 * 1000;

/** The first day a show can have started and still count as a new series, as YYYY-MM-DD. */
export function newSeriesSince(now = Date.now()): string {
  return new Date(now - NEW_SERIES_DAYS * DAY_MS).toISOString().slice(0, 10);
}

/** True for a scripted series that first aired within the last two years. */
export function isNewSeries(r: { first_air_date?: string; genre_ids?: number[] }, now = Date.now()): boolean {
  if (!r.first_air_date || r.first_air_date < newSeriesSince(now)) return false;
  return !(r.genre_ids ?? []).some((g) => NOT_A_SERIES_GENRES.includes(g));
}

const GREEK_LANGUAGE = 'el-GR';

/** True when the text has Greek letters in it (basic and extended Greek blocks). */
export function hasGreekLetters(text: string): boolean {
  return /[\u0370-\u03FF\u1F00-\u1FFF]/.test(text);
}

// Lower case, accents off, final sigma folded, so "Ελληνικές Σειρές" matches "ελληνικες σειρες".
const fold = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');

const GREECE_WORDS = new Set(['greek', 'greece', 'ελληνικα', 'ελληνικεσ', 'ελληνικη', 'ελληνικο', 'ελλαδα']);
const TV_WORDS = new Set([
  'tv', 'television', 'show', 'shows', 'series', 'from', 'in', 'made',
  'σειρα', 'σειρεσ', 'τηλεοραση', 'εκπομπη', 'εκπομπεσ', 'απο', 'την',
]);

/**
 * A search for Greek TV as a whole, like "greek shows", "greek tv" or "ελληνικές σειρές",
 * rather than for one title. These get the popular shows made in Greece first.
 */
export function isGreekTvQuery(query: string): boolean {
  const words = fold(query).split(/[^\p{L}]+/u).filter(Boolean);
  return words.some((w) => GREECE_WORDS.has(w)) && words.every((w) => GREECE_WORDS.has(w) || TV_WORDS.has(w));
}

const OFFER_KEYS: [string, OfferType][] = [
  ['flatrate', 'subscription'],
  ['free', 'free'],
  ['ads', 'ads'],
  ['rent', 'rent'],
  ['buy', 'buy'],
];

interface TmdbVideo {
  key: string;
  site: string;
  type: string;
  official?: boolean;
  iso_639_1?: string;
}

/** The best trailer to play: official YouTube trailers first, then teasers. */
export function pickTrailer(videos: TmdbVideo[]): string | undefined {
  const rank = (v: TmdbVideo) =>
    (v.type === 'Trailer' ? 0 : v.type === 'Teaser' ? 2 : 4) + (v.official === false ? 1 : 0) + (v.iso_639_1 && v.iso_639_1 !== 'en' ? 1 : 0);
  return videos
    .filter((v) => v.site === 'YouTube' && v.key && ['Trailer', 'Teaser', 'Clip'].includes(v.type))
    .sort((a, b) => rank(a) - rank(b))[0]?.key;
}

interface TmdbImage {
  file_path: string;
  vote_average?: number;
  vote_count?: number;
}

/** The best few pictures, by TMDB's votes. */
export function pickStills(images: TmdbImage[], max = 6): string[] {
  return [...images]
    .sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0) || (b.vote_count ?? 0) - (a.vote_count ?? 0))
    .slice(0, max)
    .map((i) => i.file_path);
}

/** A film's keywords come as `keywords`, a show's as `results`. */
interface TmdbKeywords {
  keywords?: Keyword[];
  results?: Keyword[];
}

const keywordNames = (k?: TmdbKeywords) => (k?.keywords ?? k?.results ?? []).map((w) => w.name.toLowerCase());

type ProvidersByType = Record<string, { provider_name: string }[] | string>;

function offersFor(byType: ProvidersByType | undefined, country: string): ProviderOffer[] {
  if (!byType) return [];
  const offers: ProviderOffer[] = [];
  for (const [key, offer] of OFFER_KEYS) {
    const list = byType[key];
    if (!Array.isArray(list)) continue;
    for (const p of list) offers.push({ service: p.provider_name, offer, country: country.toUpperCase() });
  }
  return offers;
}

// Greek channels on TMDB, and the app each one streams its shows on.
// ERTFLIX is free and works outside Greece; most others mainly stream inside Greece.
const GREEK_NETWORK_APPS: [match: RegExp, app: string, offer: OfferType][] = [
  [/^(ert|net\b|ert ?world)/i, 'ERTFLIX', 'free'],
  [/^ant ?1/i, 'ANT1+', 'subscription'],
  [/^mega/i, 'Mega Play', 'subscription'],
  [/^alpha/i, 'Alpha', 'subscription'],
  [/^ska[iï]/i, 'SKAI', 'subscription'],
  [/^open/i, 'OPEN', 'subscription'],
  [/^star channel/i, 'Star', 'subscription'],
];

/** The Greek app a TMDB network streams on, if it is a Greek channel. */
export function greekAppFor(network: string): { service: string; offer: OfferType } | undefined {
  const hit = GREEK_NETWORK_APPS.find(([match]) => match.test(network.trim()));
  return hit ? { service: hit[1], offer: hit[2] } : undefined;
}

/**
 * For a show made in Greece, where it streams in Greece, after the person's own country:
 * JustWatch's Greek listings, then the app of each Greek channel that aired it.
 */
export function greekOffers(
  title: Pick<TmdbResult, 'origin_country' | 'original_language' | 'networks'>,
  byCountry: Record<string, ProvidersByType>,
  country: string,
): ProviderOffer[] {
  const greek = title.origin_country?.includes('GR') || title.original_language === 'el';
  if (!greek) return [];
  const home = country.toUpperCase();
  const offers = home === 'GR' ? [] : offersFor(byCountry.GR, 'GR');
  const have = new Set([...offers, ...offersFor(byCountry[home], home)].map((o) => o.service.toLowerCase()));
  for (const n of title.networks ?? []) {
    const app = greekAppFor(n.name);
    if (app && !have.has(app.service.toLowerCase())) {
      have.add(app.service.toLowerCase());
      offers.push({ ...app, country: 'GR' });
    }
  }
  return offers;
}

export class TmdbProvider implements MetadataProvider, AvailabilityProvider, DiscoveryProvider {
  readonly name = 'tmdb';
  private readonly token: string;
  private readonly fetchFn: FetchFn;

  private readonly wait: (ms: number) => Promise<void>;

  constructor(readAccessToken: string, fetchFn: FetchFn = fetch, wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))) {
    if (!readAccessToken) throw new Error('TMDB read access token is missing');
    this.token = readAccessToken;
    this.fetchFn = fetchFn;
    this.wait = wait;
  }

  private async get(pathAndQuery: string): Promise<unknown> {
    for (let tries = 0; ; tries++) {
      try {
        return await getJson(this.fetchFn, this.name, `${BASE}${pathAndQuery}`, {
          headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' },
        });
      } catch (err) {
        // Too many requests at once: TMDB takes them again a moment later. The
        // waits differ, so the ones refused together don't all come back together.
        if (!(err instanceof ProviderError) || err.status !== 429 || tries >= 3) throw err;
        await this.wait(400 * 2 ** tries * (0.75 + Math.random() / 2));
      }
    }
  }

  async searchTitles(query: string): Promise<ProviderTitle[]> {
    const q = encodeURIComponent(query.trim());
    if (!q) return [];
    // Typed in Greek: ask for Greek names, so results read the way the person searched.
    const lang = hasGreekLetters(query) ? `&language=${GREEK_LANGUAGE}` : '';
    const [greekTv, data] = await Promise.all([
      isGreekTvQuery(query) ? this.greekTv(lang) : Promise.resolve([]),
      this.get(`/search/multi?query=${q}&include_adult=false${lang}`) as Promise<{ results?: TmdbResult[] }>,
    ]);
    const found = (data.results ?? [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => normalizeTmdbTitle(r, r.media_type === 'movie' ? 'movie' : 'show'));
    const seen = new Set(greekTv.map((t) => `${t.kind}:${t.externalId}`));
    return [...greekTv, ...found.filter((t) => !seen.has(`${t.kind}:${t.externalId}`))];
  }

  /** The most popular shows made in Greece. No vote minimum: most Greek shows have few TMDB votes. */
  private async greekTv(lang: string): Promise<ProviderTitle[]> {
    const data = (await this.get(
      `/discover/tv?with_origin_country=GR&sort_by=popularity.desc&include_adult=false${lang}`,
    ).catch(() => ({}))) as { results?: TmdbResult[] };
    return (data.results ?? []).map((r) => normalizeTmdbTitle(r, 'show'));
  }

  async getTitle(kind: TitleKind, externalId: string): Promise<ProviderTitle> {
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}`)) as TmdbResult;
    return normalizeTmdbTitle(data, kind);
  }

  /**
   * How long a film is, or a typical episode of a show. TMDB no longer fills in
   * an episode length for most shows, so it's the middle one of the first
   * season's: a double-length pilot or finale doesn't count for the whole show.
   */
  async lengthOf(kind: TitleKind, externalId: string): Promise<number | undefined> {
    if (kind === 'movie') return (await this.getTitle(kind, externalId)).runtimeMinutes || undefined;
    const data = (await this.get(`/tv/${encodeURIComponent(externalId)}?append_to_response=season/1`)) as TmdbResult & {
      'season/1'?: { episodes?: { runtime?: number | null }[] };
      last_episode_to_air?: { runtime?: number | null } | null;
    };
    const episodes = (data['season/1']?.episodes ?? []).flatMap((e) => (e.runtime ? [e.runtime] : [])).sort((a, b) => a - b);
    return episodes[Math.floor((episodes.length - 1) / 2)] ?? (data.episode_run_time?.[0] || data.last_episode_to_air?.runtime || undefined);
  }

  async getOffers(kind: TitleKind, externalId: string, country: string): Promise<ProviderOffer[]> {
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}/watch/providers`)) as {
      results?: Record<string, Record<string, { provider_name: string }[] | string>>;
    };
    return offersFor(data.results?.[country.toUpperCase()], country);
  }

  async recommendations(kind: TitleKind, externalId: string, page = 1): Promise<ProviderTitle[]> {
    const query = page > 1 ? `?page=${Math.floor(page)}` : '';
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}/recommendations${query}`)) as { results?: TmdbResult[] };
    return (data.results ?? [])
      .filter((r) => !r.media_type || r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => normalizeTmdbTitle(r, r.media_type === 'movie' ? 'movie' : r.media_type === 'tv' ? 'show' : kind));
  }

  /**
   * What's trending this week on TMDB, across every service: just films or
   * just shows. Shows are new series only (see isNewSeries), so a page of
   * shows can hold fewer than 20.
   */
  async trendingOf(kind: 'movie' | 'show', page = 1): Promise<ProviderTitle[]> {
    const query = page > 1 ? `?page=${Math.floor(page)}` : '';
    const data = (await this.get(`/trending/${path(kind)}/week${query}`)) as { results?: TmdbResult[] };
    return (data.results ?? [])
      .filter((r) => kind === 'movie' || isNewSeries(r))
      .map((r) => normalizeTmdbTitle(r, kind));
  }

  /** The provider ids a title streams on in a country: subscription, free or with ads. */
  async streamingProviderIds(kind: TitleKind, externalId: string, region: string): Promise<number[]> {
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}/watch/providers`)) as {
      results?: Record<string, Record<string, { provider_id: number }[] | string>>;
    };
    const local = data.results?.[region.toUpperCase()] ?? {};
    return ['flatrate', 'free', 'ads'].flatMap((k) => {
      const list = local[k];
      return Array.isArray(list) ? list.map((p) => p.provider_id) : [];
    });
  }

  /** Every streaming service TMDB knows of in a country, with its provider id. */
  async watchProviders(kind: 'movie' | 'show', region: string): Promise<{ provider_id: number; provider_name: string }[]> {
    const data = (await this.get(`/watch/providers/${path(kind)}?watch_region=${encodeURIComponent(region.toUpperCase())}`)) as {
      results?: { provider_id: number; provider_name: string }[];
    };
    return data.results ?? [];
  }

  /**
   * The most popular films or shows that stream (subscription, free or with
   * ads) on any of these providers in a country. `since` (YYYY-MM-DD) keeps
   * to films released, or shows with an episode aired, from that day on.
   * Shows are new series only, as in trendingOf.
   */
  async popularOn(kind: 'movie' | 'show', providerIds: number[], region: string, page = 1, since?: string): Promise<ProviderTitle[]> {
    if (!providerIds.length) return [];
    const params = new URLSearchParams({
      sort_by: 'popularity.desc',
      include_adult: 'false',
      // A few votes keeps out padding nobody has watched.
      'vote_count.gte': '10',
      watch_region: region.toUpperCase(),
      // A pipe means "any of these".
      with_watch_providers: providerIds.join('|'),
      with_watch_monetization_types: 'flatrate|free|ads',
      page: String(Math.max(1, Math.floor(page))),
    });
    if (since) params.set(kind === 'movie' ? 'primary_release_date.gte' : 'air_date.gte', since);
    if (kind === 'show') {
      params.set('first_air_date.gte', newSeriesSince());
      params.set('without_genres', NOT_A_SERIES_GENRES.join(','));
    }
    const data = (await this.get(`/discover/${path(kind)}?${params}`)) as { results?: TmdbResult[] };
    return (data.results ?? [])
      .filter((r) => kind === 'movie' || isNewSeries(r))
      .map((r) => normalizeTmdbTitle(r, kind));
  }

  /**
   * Well-liked, popular titles with every one of the genres and any one of the
   * keywords, for searches like "murder mystery".
   */
  async discover(kind: TitleKind, filter: DiscoverFilter): Promise<ProviderTitle[]> {
    if (!filter.genreIds.length && !filter.keywordIds.length) return [];
    const params = new URLSearchParams({
      sort_by: 'popularity.desc',
      include_adult: 'false',
      'vote_count.gte': kind === 'movie' ? '100' : '30',
      'vote_average.gte': '6',
      page: String(Math.max(1, Math.floor(filter.page ?? 1))),
    });
    // A comma means "all of these", a pipe "any of these".
    if (filter.genreIds.length) params.set('with_genres', filter.genreIds.join(','));
    if (filter.keywordIds.length) params.set('with_keywords', filter.keywordIds.join('|'));
    if (filter.language) params.set('with_original_language', filter.language);
    const data = (await this.get(`/discover/${path(kind)}?${params}`)) as { results?: TmdbResult[] };
    return (data.results ?? []).map((r) => normalizeTmdbTitle(r, kind));
  }

  /**
   * Well-liked, popular titles for "What to watch?": any one of the genres,
   * keywords and services, within the length and dates.
   */
  async discoverForDecider(kind: TitleKind, filter: DecideFilter): Promise<ProviderTitle[]> {
    const date = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
    const recent = !!filter.from;
    const params = new URLSearchParams({
      sort_by: 'popularity.desc',
      include_adult: 'false',
      // Well-known titles only: ones plenty of people have rated. Fewer have
      // had time to rate what's just out, and shows get fewer than films.
      'vote_count.gte': String(kind === 'movie' ? (recent ? 150 : 500) : recent ? 40 : 150),
      'vote_average.gte': '6.3',
      page: String(Math.max(1, Math.floor(filter.page))),
    });
    // A pipe means "any of these".
    if (filter.genreIds.length) params.set('with_genres', filter.genreIds.join('|'));
    if (filter.keywordIds.length) params.set('with_keywords', filter.keywordIds.join('|'));
    // News, talk, reality and soaps aren't what anyone means by "a show to watch".
    const without = [...(kind === 'show' ? [10763, 10767, 10764, 10766] : []), ...filter.withoutGenreIds];
    if (without.length) params.set('without_genres', without.join(','));
    if (filter.withoutKeywordIds.length) params.set('without_keywords', filter.withoutKeywordIds.join(','));
    if (filter.providerIds.length) {
      params.set('watch_region', filter.region.toUpperCase());
      params.set('with_watch_providers', filter.providerIds.join('|'));
      params.set('with_watch_monetization_types', 'flatrate|free|ads');
    }
    if (filter.language) params.set('with_original_language', filter.language);
    if (filter.minMinutes) params.set('with_runtime.gte', String(filter.minMinutes));
    if (filter.maxMinutes) params.set('with_runtime.lte', String(filter.maxMinutes));
    if (filter.from) params.set(`${date}.gte`, filter.from);
    if (filter.to) params.set(`${date}.lte`, filter.to);
    const data = (await this.get(`/discover/${path(kind)}?${params}`)) as { results?: TmdbResult[] };
    return (data.results ?? []).map((r) => normalizeTmdbTitle(r, kind));
  }

  async searchKeywords(query: string): Promise<Keyword[]> {
    const q = encodeURIComponent(query.trim());
    if (!q) return [];
    const data = (await this.get(`/search/keyword?query=${q}`)) as { results?: Keyword[] };
    return (data.results ?? []).map((k) => ({ id: k.id, name: k.name }));
  }

  async discoverByKeywords(kind: TitleKind, keywordIds: number[], page = 1): Promise<ProviderTitle[]> {
    if (!keywordIds.length) return [];
    // A pipe means "any of these keywords".
    const ids = keywordIds.map(String).join('|');
    const data = (await this.get(
      `/discover/${path(kind)}?with_keywords=${encodeURIComponent(ids)}&sort_by=popularity.desc&include_adult=false&vote_count.gte=20&page=${Math.max(1, Math.floor(page))}`,
    )) as { results?: TmdbResult[] };
    return (data.results ?? []).map((r) => normalizeTmdbTitle(r, kind));
  }

  async titleKeywords(kind: TitleKind, externalId: string): Promise<string[]> {
    return keywordNames((await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}/keywords`)) as TmdbKeywords);
  }

  /**
   * For filling a row on a topic. A low vote minimum when it goes by keyword,
   * as most documentaries have few votes; a genre alone has plenty of well-known titles.
   */
  async discoverTopic(kind: TitleKind, keywordIds: number[], genreIds: number[], page = 1, language?: string): Promise<ProviderTitle[]> {
    if (!keywordIds.length && !genreIds.length) return [];
    const params = new URLSearchParams({
      sort_by: 'popularity.desc',
      include_adult: 'false',
      'vote_count.gte': keywordIds.length || genreIds.includes(99) ? '10' : kind === 'movie' ? '300' : '100',
      'vote_average.gte': '6',
      page: String(Math.max(1, Math.floor(page))),
    });
    if (keywordIds.length) params.set('with_keywords', keywordIds.join('|'));
    if (language) params.set('with_original_language', language);
    if (genreIds.length) params.set('with_genres', genreIds.join(','));
    // Late-night and news shows are tagged Comedy too.
    if (kind === 'show' && !keywordIds.length) params.set('without_genres', '10763,10767');
    const data = (await this.get(`/discover/${path(kind)}?${params}`)) as { results?: TmdbResult[] };
    return (data.results ?? []).map((r) => normalizeTmdbTitle(r, kind));
  }

  async getDetails(kind: TitleKind, externalId: string, country: string, withStills = false): Promise<TitleDetails> {
    const data = (await this.get(
      `/${path(kind)}/${encodeURIComponent(externalId)}?append_to_response=videos,watch/providers,keywords${withStills ? ',images&include_image_language=null' : ''}`,
    )) as TmdbResult & {
      videos?: { results?: TmdbVideo[] };
      images?: { backdrops?: TmdbImage[] };
      keywords?: TmdbKeywords;
      'watch/providers'?: { results?: Record<string, ProvidersByType> };
    };
    const byCountry = data['watch/providers']?.results ?? {};
    const local = byCountry[country.toUpperCase()];
    return {
      ...normalizeTmdbTitle(data, kind),
      keywords: keywordNames(data.keywords),
      trailerKey: pickTrailer(data.videos?.results ?? []),
      ...(withStills ? { stills: pickStills(data.images?.backdrops ?? []) } : {}),
      watchLink: typeof local?.link === 'string' ? local.link : undefined,
      offers: [...offersFor(local, country), ...greekOffers(data, byCountry, country)],
    };
  }
}

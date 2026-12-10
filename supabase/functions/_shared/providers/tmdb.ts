import {
  type AvailabilityProvider,
  type DiscoveryProvider,
  type Keyword,
  type FetchFn,
  getJson,
  type MetadataProvider,
  type OfferType,
  type ProviderOffer,
  type ProviderTitle,
  type TitleDetails,
  type TitleKind,
} from './types.ts';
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
  genres?: { name: string }[];
  runtime?: number;
  episode_run_time?: number[];
  popularity?: number;
}

function yearOf(date?: string): number | undefined {
  const y = date ? Number(date.slice(0, 4)) : NaN;
  return Number.isFinite(y) && y > 0 ? y : undefined;
}

export function normalizeTmdbTitle(r: TmdbResult, kind: TitleKind): ProviderTitle {
  return {
    provider: 'tmdb',
    externalId: String(r.id),
    kind,
    name: (kind === 'movie' ? r.title : r.name) ?? r.name ?? r.title ?? '',
    year: yearOf(kind === 'movie' ? r.release_date : r.first_air_date),
    overview: r.overview || undefined,
    posterPath: r.poster_path ?? undefined,
    backdropPath: r.backdrop_path ?? undefined,
    genres: (r.genres ?? []).map((g) => g.name),
    runtimeMinutes: r.runtime ?? r.episode_run_time?.[0],
    popularity: r.popularity ?? 0,
  };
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

export class TmdbProvider implements MetadataProvider, AvailabilityProvider, DiscoveryProvider {
  readonly name = 'tmdb';
  private readonly token: string;
  private readonly fetchFn: FetchFn;

  constructor(readAccessToken: string, fetchFn: FetchFn = fetch) {
    if (!readAccessToken) throw new Error('TMDB read access token is missing');
    this.token = readAccessToken;
    this.fetchFn = fetchFn;
  }

  private get(pathAndQuery: string): Promise<unknown> {
    return getJson(this.fetchFn, this.name, `${BASE}${pathAndQuery}`, {
      headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' },
    });
  }

  async searchTitles(query: string): Promise<ProviderTitle[]> {
    const q = encodeURIComponent(query.trim());
    if (!q) return [];
    const data = (await this.get(`/search/multi?query=${q}&include_adult=false`)) as { results?: TmdbResult[] };
    return (data.results ?? [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => normalizeTmdbTitle(r, r.media_type === 'movie' ? 'movie' : 'show'));
  }

  async getTitle(kind: TitleKind, externalId: string): Promise<ProviderTitle> {
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}`)) as TmdbResult;
    return normalizeTmdbTitle(data, kind);
  }

  async getOffers(kind: TitleKind, externalId: string, country: string): Promise<ProviderOffer[]> {
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}/watch/providers`)) as {
      results?: Record<string, Record<string, { provider_name: string }[] | string>>;
    };
    return offersFor(data.results?.[country.toUpperCase()], country);
  }

  async recommendations(kind: TitleKind, externalId: string): Promise<ProviderTitle[]> {
    const data = (await this.get(`/${path(kind)}/${encodeURIComponent(externalId)}/recommendations`)) as { results?: TmdbResult[] };
    return (data.results ?? [])
      .filter((r) => !r.media_type || r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => normalizeTmdbTitle(r, r.media_type === 'movie' ? 'movie' : r.media_type === 'tv' ? 'show' : kind));
  }

  /** What's trending this week on TMDB, across every service: shows and films together. */
  async trending(): Promise<ProviderTitle[]> {
    const data = (await this.get(`/trending/all/week`)) as { results?: TmdbResult[] };
    return (data.results ?? [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => normalizeTmdbTitle(r, r.media_type === 'movie' ? 'movie' : 'show'));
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

  async getDetails(kind: TitleKind, externalId: string, country: string): Promise<TitleDetails> {
    const data = (await this.get(
      `/${path(kind)}/${encodeURIComponent(externalId)}?append_to_response=videos,watch/providers`,
    )) as TmdbResult & {
      videos?: { results?: TmdbVideo[] };
      'watch/providers'?: { results?: Record<string, ProvidersByType> };
    };
    const local = data['watch/providers']?.results?.[country.toUpperCase()];
    return {
      ...normalizeTmdbTitle(data, kind),
      trailerKey: pickTrailer(data.videos?.results ?? []),
      watchLink: typeof local?.link === 'string' ? local.link : undefined,
      offers: offersFor(local, country),
    };
  }
}

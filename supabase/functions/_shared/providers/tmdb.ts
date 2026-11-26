import {
  type AvailabilityProvider,
  type FetchFn,
  getJson,
  type MetadataProvider,
  type OfferType,
  type ProviderOffer,
  type ProviderTitle,
  type TitleKind,
} from './types.ts';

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

export class TmdbProvider implements MetadataProvider, AvailabilityProvider {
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
    const byType = data.results?.[country.toUpperCase()];
    if (!byType) return [];
    const offers: ProviderOffer[] = [];
    for (const [key, offer] of OFFER_KEYS) {
      const list = byType[key];
      if (!Array.isArray(list)) continue;
      for (const p of list) {
        offers.push({ service: p.provider_name, offer, country: country.toUpperCase() });
      }
    }
    return offers;
  }
}

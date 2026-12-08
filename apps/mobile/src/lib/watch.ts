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
  return { kind: t.kind, externalId: t.externalId, name: t.name, year: t.year, posterPath: t.posterPath };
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
}

export const SERVICES: Service[] = [
  { id: 'netflix', name: 'Netflix', matches: ['netflix'] },
  { id: 'prime', name: 'Prime Video', matches: ['amazonprimevideo', 'primevideo', 'amazonvideo'] },
  { id: 'disney', name: 'Disney+', matches: ['disneyplus', 'disney+'] },
  { id: 'max', name: 'Max', matches: ['max', 'hbomax'] },
  { id: 'hulu', name: 'Hulu', matches: ['hulu'] },
  { id: 'apple', name: 'Apple TV+', matches: ['appletvplus', 'appletv+'] },
  { id: 'peacock', name: 'Peacock', matches: ['peacock'] },
  { id: 'paramount', name: 'Paramount+', matches: ['paramountplus', 'paramount+'] },
  { id: 'youtube', name: 'YouTube', matches: ['youtube'] },
  { id: 'espn', name: 'ESPN+', matches: ['espnplus', 'espn+'] },
  { id: 'starz', name: 'Starz', matches: ['starz'] },
  { id: 'mgm', name: 'MGM+', matches: ['mgmplus', 'mgm+'] },
  { id: 'amc', name: 'AMC+', matches: ['amcplus', 'amc+'] },
  { id: 'britbox', name: 'BritBox', matches: ['britbox'] },
  { id: 'crunchyroll', name: 'Crunchyroll', matches: ['crunchyroll'] },
  { id: 'tubi', name: 'Tubi', matches: ['tubi'] },
  { id: 'pluto', name: 'Pluto TV', matches: ['plutotv'] },
  { id: 'fubo', name: 'Fubo', matches: ['fubotv', 'fubo'] },
  { id: 'sling', name: 'Sling TV', matches: ['slingtv'] },
  { id: 'dazn', name: 'DAZN', matches: ['dazn'] },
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
  if (mine) return { label: `Watch on ${serviceFor(mine.service)!.name}`, mine: true };
  const free = streaming.find((o) => o.offer !== 'subscription');
  if (free) return { label: `Free on ${serviceFor(free.service)?.name ?? free.service}`, mine: false };
  const sub = streaming[0];
  if (sub) return { label: `On ${serviceFor(sub.service)?.name ?? sub.service}`, mine: false };
  if (offers.some((o) => o.offer === 'rent' || o.offer === 'buy')) return { label: 'Rent or buy', mine: false };
  return undefined;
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

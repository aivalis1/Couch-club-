import type { BoardTitle, Category, TitleKind } from './board';

/** TMDB serves artwork from its image CDN; w342 is sharp on phones and TVs. */
export function posterUrl(posterPath?: string | null, size: 'w185' | 'w342' | 'w500' = 'w342'): string | undefined {
  if (!posterPath) return undefined;
  return `https://image.tmdb.org/t/p/${size}${posterPath.startsWith('/') ? '' : '/'}${posterPath}`;
}

/** A search hit, as the title-search function returns it. */
export interface SearchResult {
  provider: string;
  externalId: string;
  kind: Exclude<TitleKind, 'sport'>;
  name: string;
  year?: number;
  /** When it came out, as YYYY-MM-DD: a film's release, a show's first episode. */
  releaseDate?: string;
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  genres?: string[];
  popularity?: number;
}

export const searchResultKey = (r: Pick<SearchResult, 'provider' | 'externalId' | 'kind'>) =>
  `${r.provider}:${r.kind}:${r.externalId}`;

// Row shapes of the nested board query in boardApi.ts.
export interface TitleRow {
  id: string;
  kind: 'movie' | 'show';
  name: string;
  year: number | null;
  poster_path: string | null;
  backdrop_path?: string | null;
  external_ids?: { provider: string; external_id: string }[] | null;
}
export interface ShelfItemRow {
  position: number;
  added_at: string;
  titles: TitleRow | null;
}
export interface ShelfRow {
  id: string;
  name: string;
  position: number;
  /** Set on live sports rows: what they put first. */
  rules?: unknown;
  shelf_items: ShelfItemRow[] | null;
}
export interface CategoryRow {
  id: string;
  name: string;
  position: number;
  shelves: ShelfRow[] | null;
}

/** A catalog title's TMDB id, if it came from TMDB. */
export const tmdbId = (row: Pick<TitleRow, 'external_ids'>) =>
  row.external_ids?.find((e) => e.provider === 'tmdb')?.external_id;

export function toBoardTitle(row: TitleRow): BoardTitle {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    year: row.year ?? undefined,
    posterUrl: posterUrl(row.poster_path),
    posterPath: row.poster_path ?? undefined,
    backdropPath: row.backdrop_path ?? undefined,
    externalId: tmdbId(row),
  };
}

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

/**
 * Turns the board query's rows into categories with shelves and titles,
 * everything in position order (ties broken by when the title was added).
 */
export function toCategories(rows: CategoryRow[]): Category[] {
  return [...rows].sort(byPosition).map((c) => ({
    id: c.id,
    name: c.name,
    position: c.position,
    shelves: [...(c.shelves ?? [])].sort(byPosition).map((s) => ({
      id: s.id,
      name: s.name,
      position: s.position,
      ...(s.rules != null ? { rules: s.rules } : {}),
      items: [...(s.shelf_items ?? [])]
        .filter((i): i is ShelfItemRow & { titles: TitleRow } => !!i.titles)
        .sort((a, b) => a.position - b.position || a.added_at.localeCompare(b.added_at))
        .map((i) => toBoardTitle(i.titles)),
    })),
  }));
}

/** Finds a shelf and the category it sits in. */
export function findShelf(categories: Category[], shelfId: string) {
  for (const category of categories) {
    const shelf = category.shelves.find((s) => s.id === shelfId);
    if (shelf) return { category, shelf };
  }
  return undefined;
}

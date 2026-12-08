export type TitleKind = 'movie' | 'show' | 'sport';

export interface BoardTitle {
  id: string;
  name: string;
  kind: TitleKind;
  year?: number;
  posterUrl?: string;
  /** ISO date of the newest unwatched episode, if any. */
  newEpisodeAt?: string;
}

export interface Shelf {
  id: string;
  name: string;
  position: number;
  items: BoardTitle[];
}

export interface Category {
  id: string;
  name: string;
  position: number;
  shelves: Shelf[];
}

export interface BoardRow {
  key: string;
  categoryName: string;
  shelfName: string;
  items: BoardTitle[];
}

/**
 * Flattens categories into the horizontal rows the home board draws:
 * categories in position order, shelves in position order inside each,
 * empty shelves left out.
 */
export function toBoardRows(categories: Category[]): BoardRow[] {
  return [...categories]
    .sort((a, b) => a.position - b.position)
    .flatMap((category) =>
      [...category.shelves]
        .sort((a, b) => a.position - b.position)
        .filter((shelf) => shelf.items.length > 0)
        .map((shelf) => ({
          key: `${category.id}:${shelf.id}`,
          categoryName: category.name,
          shelfName: shelf.name,
          items: shelf.items,
        })),
    );
}

/**
 * Picks the "Up next" hero: the title with the most recent new episode,
 * or the first title on the board when nothing new has aired.
 */
export function pickUpNext(rows: BoardRow[]): BoardTitle | undefined {
  const all = rows.flatMap((row) => row.items);
  const withNew = all
    .filter((t) => t.newEpisodeAt)
    .sort((a, b) => Date.parse(b.newEpisodeAt!) - Date.parse(a.newEpisodeAt!));
  return withNew[0] ?? all[0];
}

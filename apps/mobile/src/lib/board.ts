export type TitleKind = 'movie' | 'show' | 'sport';

export interface BoardTitle {
  id: string;
  name: string;
  kind: TitleKind;
  year?: number;
  posterUrl?: string;
  /** TMDB poster path, kept so a title can be opened or shared again. */
  posterPath?: string;
  /** TMDB backdrop path: the wide still used for big feed cards. */
  backdropPath?: string;
  /** The title's TMDB id, used to ask for picks based on it. */
  externalId?: string;
  /** ISO date of the newest unwatched episode, if any. */
  newEpisodeAt?: string;
}

export interface Shelf {
  id: string;
  name: string;
  position: number;
  /** A live sports row's picks (see liveSports.ts); unset on title rows. */
  rules?: unknown;
  items: BoardTitle[];
}

export interface Category {
  id: string;
  name: string;
  position: number;
  shelves: Shelf[];
}

// Search by what a show is like, not by its name: "murder mystery",
// "funny sci-fi", "scary movies". Kept free of Deno and HTTP so it can be tested.
import { inLanguages, languagesFor, namedLanguages } from './languages.ts';
import type { Keyword, ProviderTitle, TitleKind } from './providers/types.ts';

/** What a mood search filters on, for one kind. Genres must all match; any one keyword is enough. */
export interface DiscoverFilter {
  genreIds: number[];
  keywordIds: number[];
  page?: number;
  /** Only titles first made in this language, like "en". */
  language?: string;
}

export interface MoodProvider {
  searchKeywords(query: string): Promise<Keyword[]>;
  discover(kind: TitleKind, filter: DiscoverFilter): Promise<ProviderTitle[]>;
}

interface Genre {
  label: string;
  movie?: number;
  show?: number;
}

// TMDB's genre ids. Shows and films use different lists, and some genres
// (horror, thriller, romance) exist only for films; for shows those words
// fall back to TMDB keywords instead.
const G = {
  action: { label: 'Action', movie: 28, show: 10759 },
  adventure: { label: 'Adventure', movie: 12, show: 10759 },
  animation: { label: 'Animation', movie: 16, show: 16 },
  comedy: { label: 'Comedy', movie: 35, show: 35 },
  crime: { label: 'Crime', movie: 80, show: 80 },
  documentary: { label: 'Documentary', movie: 99, show: 99 },
  drama: { label: 'Drama', movie: 18, show: 18 },
  family: { label: 'Family', movie: 10751, show: 10751 },
  fantasy: { label: 'Fantasy', movie: 14, show: 10765 },
  history: { label: 'History', movie: 36 },
  horror: { label: 'Horror', movie: 27 },
  music: { label: 'Music', movie: 10402 },
  mystery: { label: 'Mystery', movie: 9648, show: 9648 },
  romance: { label: 'Romance', movie: 10749 },
  scifi: { label: 'Sci-fi', movie: 878, show: 10765 },
  thriller: { label: 'Thriller', movie: 53 },
  war: { label: 'War', movie: 10752, show: 10768 },
  western: { label: 'Western', movie: 37, show: 37 },
  reality: { label: 'Reality', show: 10764 },
  kids: { label: 'Kids', movie: 10751, show: 10762 },
} satisfies Record<string, Genre>;

// The words people use for each genre.
const GENRE_WORDS: Record<string, Genre> = {
  action: G.action,
  adventure: G.adventure, adventures: G.adventure,
  animated: G.animation, animation: G.animation, cartoon: G.animation, cartoons: G.animation,
  comedy: G.comedy, comedies: G.comedy, funny: G.comedy, sitcom: G.comedy, sitcoms: G.comedy, hilarious: G.comedy,
  crime: G.crime, criminal: G.crime, gangster: G.crime, gangsters: G.crime, mafia: G.crime,
  documentary: G.documentary, documentaries: G.documentary, doc: G.documentary, docs: G.documentary, docuseries: G.documentary,
  drama: G.drama, dramas: G.drama,
  family: G.family,
  fantasy: G.fantasy,
  history: G.history, historical: G.history,
  horror: G.horror, scary: G.horror, spooky: G.horror, creepy: G.horror,
  music: G.music, musical: G.music, musicals: G.music,
  mystery: G.mystery, mysteries: G.mystery, whodunit: G.mystery, whodunits: G.mystery,
  romance: G.romance, romantic: G.romance, romcom: G.romance, romcoms: G.romance,
  'sci-fi': G.scifi, scifi: G.scifi, 'science fiction': G.scifi,
  thriller: G.thriller, thrillers: G.thriller, suspense: G.thriller,
  war: G.war,
  western: G.western, westerns: G.western,
  reality: G.reality,
  kids: G.kids, children: G.kids,
};

// Words that also need a keyword for kinds whose genre list lacks them, e.g. horror shows.
const GENRE_KEYWORD: Partial<Record<string, string>> = {
  History: 'history', Horror: 'horror', Music: 'music', Romance: 'romance', Thriller: 'thriller',
};

// Words that say nothing about what the person wants.
const FILLER = new Set([
  'a', 'an', 'and', 'the', 'of', 'for', 'with', 'about', 'like', 'some', 'something', 'me', 'my', 'i', 'to', 'in', 'on',
  'show', 'shows', 'series', 'tv', 'movie', 'movies', 'film', 'films', 'good', 'best', 'great', 'top', 'new', 'old',
  'recommend', 'recommendations', 'recommended', 'watch', 'want', 'that', 'is', 'are', 'or', 'stuff', 'type', 'kind',
]);

export interface MoodQuery {
  /** Genres the person named, like Mystery. */
  genres: Genre[];
  /** Other words worth looking up as TMDB keywords, like "murder" or "time travel". */
  words: string[];
  /** Only shows, or only films, when the person said so. */
  only?: TitleKind;
}

/** Splits "funny murder mystery shows" into genres (Comedy, Mystery) and keyword words (murder). */
export function parseMood(raw: string): MoodQuery {
  const text = raw.toLowerCase().replace(/science fiction/g, 'scifi').replace(/rom-com/g, 'romcom').replace(/true crime/g, 'truecrime');
  const tokens = text.split(/[^a-z0-9'-]+/).map((w) => w.replace(/^[-']+|[-']+$/g, '')).filter(Boolean);
  const saysShows = tokens.some((w) => ['show', 'shows', 'series', 'tv', 'sitcom', 'sitcoms', 'docuseries'].includes(w));
  const saysFilms = tokens.some((w) => ['movie', 'movies', 'film', 'films'].includes(w));
  const genres: Genre[] = [];
  const words: string[] = [];
  for (const w of tokens) {
    if (w === 'truecrime') {
      for (const g of [G.crime, G.documentary]) if (!genres.includes(g)) genres.push(g);
      continue;
    }
    const g = GENRE_WORDS[w];
    if (g) {
      if (!genres.includes(g)) genres.push(g);
    } else if (!FILLER.has(w) && w.length > 1 && !/^\d+$/.test(w)) {
      words.push(w);
    }
  }
  return {
    genres: genres.slice(0, 3),
    words: [...new Set(words)].slice(0, 4),
    only: saysShows && !saysFilms ? 'show' : saysFilms && !saysShows ? 'movie' : undefined,
  };
}

const singular = (w: string) => (w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** The TMDB keywords for the leftover words: the whole phrase if TMDB knows it ("time travel"), otherwise each word. */
async function keywordIds(provider: MoodProvider, words: string[]): Promise<{ ids: number[]; names: string[] }> {
  const exact = async (term: string) => {
    const found = await provider.searchKeywords(term).catch(() => [] as Keyword[]);
    const wanted = new Set([term, singular(term), term.split(' ').map(singular).join(' ')]);
    const hits = found.filter((k) => wanted.has(k.name.toLowerCase()));
    return hits.slice(0, 2);
  };
  if (!words.length) return { ids: [], names: [] };
  let hits: Keyword[] = [];
  if (words.length > 1) hits = await exact(words.join(' '));
  if (!hits.length) hits = (await Promise.all(words.map((w) => exact(w)))).flat();
  const ids: number[] = [];
  const names: string[] = [];
  for (const k of hits) {
    if (ids.includes(k.id)) continue;
    ids.push(k.id);
    names.push(k.name.toLowerCase());
  }
  return { ids: ids.slice(0, 5), names: names.slice(0, 5) };
}

export interface MoodResults {
  /** What the search understood, for the heading: ["Mystery", "murder"]. Empty when it found no mood. */
  understood: string[];
  shows: ProviderTitle[];
  movies: ProviderTitle[];
}

const NONE: MoodResults = { understood: [], shows: [], movies: [] };

/**
 * Shows and films that fit a mood: the genres it names must all match, and
 * when it names other things ("murder"), titles tagged with any of them.
 * If that is too narrow, it widens to just the keywords, then just the genres.
 */
export async function moodSearch(provider: MoodProvider, raw: string, limit = 20): Promise<MoodResults> {
  const mood = parseMood(raw);
  if (!mood.genres.length && !mood.words.length) return NONE;
  // Only exact keyword matches count, so stray words (like a title's name) don't pull in noise.
  const kw = await keywordIds(provider, mood.words);
  if (!mood.genres.length && !kw.ids.length) return NONE;

  const named = namedLanguages(raw);
  const languages: (string | undefined)[] = named === 'any' ? [undefined] : (named ?? languagesFor('US'));
  const extraKeywords = new Map<string, number[]>();
  const forKind = async (kind: TitleKind): Promise<ProviderTitle[]> => {
    if (mood.only && mood.only !== kind) return [];
    const genreIds = mood.genres.map((g) => g[kind]).filter((id): id is number => typeof id === 'number');
    // A genre this kind lacks (horror shows) becomes a keyword instead.
    const missing = mood.genres.filter((g) => g[kind] === undefined).map((g) => GENRE_KEYWORD[g.label]).filter((w): w is string => !!w);
    let keywords = kw.ids;
    if (missing.length) {
      const key = missing.join(' ');
      if (!extraKeywords.has(key)) extraKeywords.set(key, (await keywordIds(provider, missing).catch(() => ({ ids: [] }))).ids);
      keywords = [...keywords, ...(extraKeywords.get(key) ?? [])];
    }
    if (!genreIds.length && !keywords.length) return [];
    // English unless the search asks for something else, as popularity is worldwide.
    const run = async (filter: DiscoverFilter) => {
      const lists = await Promise.all(
        languages.map((language) =>
          provider
            .discover(kind, language ? { ...filter, language } : filter)
            .then((l) => l.filter((t) => inLanguages(t, language ? [language] : undefined)))
            .catch(() => [] as ProviderTitle[]),
        ),
      );
      return lists.length > 1 ? lists.flat().sort((a, b) => b.popularity - a.popularity) : lists[0];
    };
    let found = await run({ genreIds, keywordIds: keywords });
    if (found.length < 4 && genreIds.length && keywords.length) {
      const wider = await run({ genreIds: [], keywordIds: keywords });
      found = merge(found, wider.length >= 4 ? wider : await run({ genreIds, keywordIds: [] }));
    }
    return found.slice(0, limit);
  };

  const [shows, movies] = await Promise.all([forKind('show'), forKind('movie')]);
  if (!shows.length && !movies.length) return NONE;
  return { understood: [...mood.genres.map((g) => g.label), ...kw.names], shows, movies };
}

function merge(a: ProviderTitle[], b: ProviderTitle[]): ProviderTitle[] {
  const seen = new Set(a.map((t) => t.externalId));
  return [...a, ...b.filter((t) => !seen.has(t.externalId))];
}

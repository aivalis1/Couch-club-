// "What to watch?": turns the answers to a few quick questions (movie or
// show, mood, how long, how new) into titles to choose from. Kept free of Deno
// and HTTP so it can be tested.
import { languagesFor } from './languages.ts';
import type { Keyword, ProviderTitle, TitleKind } from './providers/types.ts';

const KINDS = ['movie', 'show', 'any'] as const;
const LENGTHS = ['short', 'long', 'any'] as const;
const ERAS = ['new', 'classic', 'any'] as const;

interface MoodRule {
  /** Any one of these TMDB genres is enough. */
  movie: number[];
  show: number[];
  /** For shows, whose genre list has no horror or romance: a TMDB keyword instead. */
  showKeyword?: string;
  /** Genres that would make it something else: a comedy that is also a drama isn't what "make me laugh" means. */
  movieWithout?: number[];
  showWithout?: number[];
}

/**
 * TMDB's own adult flag misses very sexual titles (some anime series), so
 * anything tagged with one of these keywords is left out too.
 */
export const NEVER_KEYWORDS = ['hentai', 'ecchi', 'erotica', 'softcore'];

const ACTION = 28;
const ANIMATION = 16;
const COMEDY = 35;
const CRIME = 80;
const DOCUMENTARY = 99;
const DRAMA = 18;
const FAMILY = 10751;
const FANTASY = 14;
const HORROR = 27;
const MYSTERY = 9648;
const ROMANCE = 10749;
const SCIFI = 878;
const THRILLER = 53;
const SHOW_ACTION = 10759;
const SHOW_KIDS = 10762;
const SHOW_SCIFI = 10765;

// Keep in step with the app's list (apps/mobile/src/lib/decide.ts MOODS).
export const MOOD_RULES: Record<string, MoodRule> = {
  laugh: { movie: [COMEDY], show: [COMEDY], movieWithout: [DRAMA, HORROR, THRILLER, ANIMATION], showWithout: [DRAMA, SHOW_KIDS, FAMILY] },
  guessing: { movie: [MYSTERY], show: [MYSTERY], movieWithout: [ANIMATION, FAMILY], showWithout: [ANIMATION, COMEDY, SHOW_KIDS] },
  action: { movie: [ACTION], show: [SHOW_ACTION], movieWithout: [ANIMATION, FAMILY], showWithout: [ANIMATION, COMEDY, SHOW_KIDS] },
  scare: { movie: [HORROR], show: [], showKeyword: 'horror', movieWithout: [ANIMATION, COMEDY], showWithout: [ANIMATION, COMEDY, SHOW_KIDS] },
  romance: { movie: [ROMANCE], show: [], showKeyword: 'romance', movieWithout: [ANIMATION, HORROR], showWithout: [ANIMATION, CRIME, SHOW_KIDS] },
  world: { movie: [SCIFI, FANTASY], show: [SHOW_SCIFI], movieWithout: [ANIMATION], showWithout: [ANIMATION, SHOW_KIDS] },
  drama: { movie: [DRAMA], show: [DRAMA], movieWithout: [COMEDY, ANIMATION, FAMILY, HORROR, SCIFI, FANTASY], showWithout: [COMEDY, ANIMATION, FAMILY, SHOW_KIDS, SHOW_SCIFI] },
  // Joke documentaries (Jackass, Cunk) teach nobody anything.
  learn: { movie: [DOCUMENTARY], show: [DOCUMENTARY], movieWithout: [COMEDY], showWithout: [COMEDY] },
  family: { movie: [FAMILY], show: [FAMILY], movieWithout: [HORROR] },
  surprise: { movie: [], show: [], showWithout: [SHOW_KIDS] },
};

export interface DecideAnswers {
  kind: TitleKind | 'any';
  mood: string;
  length: (typeof LENGTHS)[number];
  era: (typeof ERAS)[number];
}

/** What one TMDB search for the decider filters on. */
export interface DecideFilter {
  /** Any one is enough. */
  genreIds: number[];
  keywordIds: number[];
  withoutGenreIds: number[];
  withoutKeywordIds: number[];
  /** Any one is enough; empty means every service. */
  providerIds: number[];
  region: string;
  minMinutes?: number;
  maxMinutes?: number;
  /** YYYY-MM-DD, first aired or released. */
  from?: string;
  to?: string;
  /** Only titles first made in this language, like "en". */
  language?: string;
  page: number;
}

export interface DecideProvider {
  searchKeywords(query: string): Promise<Keyword[]>;
  discoverForDecider(kind: TitleKind, filter: DecideFilter): Promise<ProviderTitle[]>;
  getTitle(kind: TitleKind, externalId: string): Promise<ProviderTitle>;
}

/** What had to give to find enough titles, in the order it is let go. */
export type Relaxed = 'length' | 'era' | 'services';

/** `fits` is false for a title found only after letting an answer go. */
export type DecideTitle = ProviderTitle & { fits: boolean };

export function parseDecideRequest(body: unknown): DecideAnswers | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const { kind, mood, length, era } = body as Record<string, unknown>;
  if (typeof mood !== 'string' || !Object.hasOwn(MOOD_RULES, mood)) return undefined;
  const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find((x) => x === v);
  return {
    kind: oneOf(KINDS, kind) ?? 'any',
    mood,
    length: oneOf(LENGTHS, length) ?? 'any',
    era: oneOf(ERAS, era) ?? 'any',
  };
}

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function minutes(kind: TitleKind, length: DecideAnswers['length']): Pick<DecideFilter, 'minMinutes' | 'maxMinutes'> {
  // The lower limits keep out titles whose length TMDB doesn't know (0 minutes).
  if (length === 'short') return kind === 'movie' ? { minMinutes: 60, maxMinutes: 100 } : { minMinutes: 10, maxMinutes: 35 };
  if (length === 'long') return kind === 'movie' ? { minMinutes: 120 } : { minMinutes: 40 };
  return {};
}

function dates(era: DecideAnswers['era'], now: number): Pick<DecideFilter, 'from' | 'to'> {
  if (era === 'new') return { from: day(now - 2 * YEAR_MS), to: day(now) };
  if (era === 'classic') return { to: '1999-12-31' };
  // Never something that isn't out yet.
  return { to: day(now) };
}

/** Fewer than this isn't much of a choice, so an answer is let go. */
export const ENOUGH = 12;
/** Their own apps are only let go when almost nothing is on them: few titles they can watch beat many they can't. */
const ENOUGH_ON_SERVICES = 4;
/** The most titles sent back. */
const MOST = 60;
/** Titles looked up at once. */
const LOOKUPS = 20;

const keyOf = (t: ProviderTitle) => `${t.kind}:${t.externalId}`;

/**
 * Titles that fit the answers, in a new order each time, so the same answers
 * don't bring the same few titles. Only in the person's own languages. If too
 * few fit, it lets go of the length, then the age, then the person's services,
 * never the mood or movie-or-show, and says what it let go of. Titles that fit
 * every answer come first and are marked, so the app can put them first too.
 */
export async function decide(
  provider: DecideProvider,
  answers: DecideAnswers,
  where: { region: string; providerIds: Record<TitleKind, number[]> },
  /** Drops titles that don't really stream on the person's services. */
  check: (kind: TitleKind, titles: ProviderTitle[], ids: number[]) => Promise<ProviderTitle[]> = async (_kind, titles) => titles,
  now = Date.now(),
  random: () => number = Math.random,
): Promise<{ results: DecideTitle[]; relaxed: Relaxed[] }> {
  const rule = MOOD_RULES[answers.mood];
  const kinds: TitleKind[] = answers.kind === 'any' ? ['movie', 'show'] : [answers.kind];
  const hasServices = kinds.some((k) => where.providerIds[k].length > 0);
  const languages = languagesFor(where.region);
  const idsOf = async (name: string) => (await provider.searchKeywords(name)).filter((k) => k.name.toLowerCase() === name).map((k) => k.id);
  const [keywordIds, never] = await Promise.all([
    rule.showKeyword && kinds.includes('show') ? idsOf(rule.showKeyword) : [],
    Promise.all(NEVER_KEYWORDS.map(idsOf)).then((ids) => ids.flat()),
  ]);
  // Whether each title streams on their services, so letting an answer go doesn't check it again.
  const streams = new Map<string, boolean>();

  const findKind = async (kind: TitleKind, relaxed: Relaxed[]): Promise<ProviderTitle[]> => {
    const onServices = hasServices && !relaxed.includes('services');
    // A mood this kind can't be searched by would bring back anything at all.
    if (kind === 'show' && rule.showKeyword && !keywordIds.length) return [];
    const providerIds = onServices ? where.providerIds[kind] : [];
    // None of the person's services carry this kind.
    if (onServices && !providerIds.length) return [];
    const filter: Omit<DecideFilter, 'page'> = {
      genreIds: rule[kind],
      keywordIds: kind === 'show' ? keywordIds : [],
      // A documentary is only an answer to "teach me something".
      withoutGenreIds: [...((kind === 'show' ? rule.showWithout : rule.movieWithout) ?? []), ...(answers.mood === 'learn' ? [] : [DOCUMENTARY])],
      withoutKeywordIds: never,
      providerIds,
      region: where.region,
      ...minutes(kind, relaxed.includes('length') ? 'any' : answers.length),
      ...dates(relaxed.includes('era') ? 'any' : answers.era, now),
    };
    // The best known, and one page from further down that changes each time.
    // With films and shows both, less of each.
    let [sure, last] = kinds.length > 1 ? [1, 3] : [2, 5];
    // TMDB leaves out every show whose episode length it hasn't filled in, which
    // is most of them. So shows are found by everything else, more of them, and
    // the length is read from each one below.
    const search: Omit<DecideFilter, 'page'> = { ...filter };
    if (kind === 'show' && (filter.minMinutes || filter.maxMinutes)) {
      delete search.minMinutes;
      delete search.maxMinutes;
      [sure, last] = [sure + 2, last + 2];
    }
    const pages = [...Array.from({ length: sure }, (_, i) => i + 1), sure + 1 + Math.floor(random() * (last - sure))];
    const found = (await Promise.all(languages.flatMap((language) => pages.map((page) => provider.discoverForDecider(kind, { ...search, language, page }))))).flat();
    const unique = [...new Map(found.map((t) => [t.externalId, t])).values()].filter((t) => t.posterPath);
    let fitting = await keepLength(provider, kind, unique, filter);
    if (providerIds.length) {
      const unknown = fitting.filter((t) => !streams.has(keyOf(t)));
      const yes = new Set((await check(kind, unknown, providerIds)).map(keyOf));
      unknown.forEach((t) => streams.set(keyOf(t), yes.has(keyOf(t))));
      fitting = fitting.filter((t) => streams.get(keyOf(t)));
    }
    return fitting;
  };

  const canRelax: Relaxed[] = [
    ...(answers.length !== 'any' ? (['length'] as const) : []),
    ...(answers.era !== 'any' ? (['era'] as const) : []),
    ...(hasServices ? (['services'] as const) : []),
  ];
  const relaxed: Relaxed[] = [];
  const seen = new Set<string>();
  const results: DecideTitle[] = [];
  for (;;) {
    const found = await Promise.all(kinds.map((kind) => findKind(kind, relaxed)));
    const fresh = (list: ProviderTitle[]) => shuffle(list.filter((t) => !seen.has(keyOf(t))), random);
    // What fitted better stays in front.
    results.push(...interleave(found.map(fresh)).map((t) => ({ ...t, fits: relaxed.length === 0 })));
    results.forEach((t) => seen.add(keyOf(t)));
    const next = canRelax[relaxed.length];
    if (!next || results.length >= (next === 'services' ? ENOUGH_ON_SERVICES : ENOUGH)) break;
    relaxed.push(next);
  }
  return { results: results.slice(0, MOST), relaxed };
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * TMDB's search by length lets some longer titles through, so each one's own
 * length is checked. One without a known length can't be said to fit. An
 * episode's length varies, and may be a long finale's, so shows get some room.
 */
async function keepLength(provider: DecideProvider, kind: TitleKind, titles: ProviderTitle[], limit: Pick<DecideFilter, 'minMinutes' | 'maxMinutes'>): Promise<ProviderTitle[]> {
  const { minMinutes, maxMinutes } = limit;
  if (!minMinutes && !maxMinutes) return titles;
  const room = kind === 'show' ? 10 : 0;
  const minutes: (number | undefined)[] = [];
  // A few at a time: TMDB refuses requests that come too fast.
  for (let i = 0; i < titles.length; i += LOOKUPS) {
    minutes.push(...(await Promise.all(titles.slice(i, i + LOOKUPS).map((t) => provider.getTitle(kind, t.externalId).then((d) => d.runtimeMinutes, () => undefined)))));
  }
  return titles.filter((_, i) => {
    const m = minutes[i];
    return !!m && m >= (minMinutes ?? 0) - room && m <= (maxMinutes ?? Infinity) + room;
  });
}

/** Takes turns between the lists, so "either" mixes films and shows. */
function interleave<T>(lists: T[][]): T[] {
  const longest = Math.max(0, ...lists.map((l) => l.length));
  return Array.from({ length: longest }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]] : []))).flat();
}

// "What to watch?": turns the answers to a few quick questions (movie or
// show, mood, how long, how new) into titles to choose from. Kept free of Deno
// and HTTP so it can be tested.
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
  /** Genres to leave out of shows. */
  showWithout?: number[];
}

/**
 * TMDB's own adult flag misses very sexual titles (some anime series), so
 * anything tagged with one of these keywords is left out too.
 */
export const NEVER_KEYWORDS = ['hentai', 'ecchi', 'erotica', 'softcore'];
const ANIMATION = 16;

// Keep in step with the app's list (apps/mobile/src/lib/decide.ts MOODS).
export const MOOD_RULES: Record<string, MoodRule> = {
  laugh: { movie: [35], show: [35] },
  guessing: { movie: [9648, 53], show: [9648, 80] },
  action: { movie: [28, 12], show: [10759] },
  scare: { movie: [27], show: [], showKeyword: 'horror' },
  romance: { movie: [10749], show: [], showKeyword: 'romance', showWithout: [ANIMATION] },
  world: { movie: [878, 14], show: [10765] },
  drama: { movie: [18], show: [18] },
  learn: { movie: [99], show: [99] },
  family: { movie: [10751], show: [10751, 10762] },
  surprise: { movie: [], show: [] },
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
  if (era === 'new') return { from: day(now - 3 * YEAR_MS), to: day(now) };
  if (era === 'classic') return { to: '1999-12-31' };
  // Never something that isn't out yet.
  return { to: day(now) };
}

/** Fewer than this isn't much of a choice, so an answer is let go. */
export const ENOUGH = 20;
/** The most titles sent back. */
const MOST = 60;
// TMDB's popularity is worldwide, so a list sorted by it can be nearly all
// Korean dramas or Japanese animation. Only titles made in English, or in the
// country's own language, are picked.
const COUNTRY_LANGUAGE: Record<string, string> = {
  AR: 'es', AT: 'de', BR: 'pt', CL: 'es', CO: 'es', CY: 'el', DE: 'de', DK: 'da', ES: 'es', FI: 'fi', FR: 'fr', GR: 'el',
  IN: 'hi', IT: 'it', JP: 'ja', KR: 'ko', MX: 'es', NL: 'nl', NO: 'no', PL: 'pl', PT: 'pt', SE: 'sv', TR: 'tr',
};
export const languagesFor = (region: string): string[] => ['en', ...(COUNTRY_LANGUAGE[region.toUpperCase()] ? [COUNTRY_LANGUAGE[region.toUpperCase()]] : [])];

const keyOf = (t: ProviderTitle) => `${t.kind}:${t.externalId}`;

/**
 * Titles that fit the answers, in a new order each time, so the same answers
 * don't bring the same few titles. Only in the person's own languages. If too
 * few fit, it lets go of the length, then the age, then the person's services,
 * never the mood or movie-or-show, and says what it let go of.
 */
export async function decide(
  provider: DecideProvider,
  answers: DecideAnswers,
  where: { region: string; providerIds: Record<TitleKind, number[]> },
  /** Drops titles that don't really stream on the person's services. */
  check: (kind: TitleKind, titles: ProviderTitle[], ids: number[]) => Promise<ProviderTitle[]> = async (_kind, titles) => titles,
  now = Date.now(),
  random: () => number = Math.random,
): Promise<{ results: ProviderTitle[]; relaxed: Relaxed[] }> {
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
      withoutGenreIds: kind === 'show' ? (rule.showWithout ?? []) : [],
      withoutKeywordIds: never,
      providerIds,
      region: where.region,
      ...minutes(kind, relaxed.includes('length') ? 'any' : answers.length),
      ...dates(relaxed.includes('era') ? 'any' : answers.era, now),
    };
    // The best known, and one page from further down that changes each time.
    // With films and shows both, less of each.
    const [sure, last] = kinds.length > 1 ? [1, 3] : [2, 5];
    const pages = [...Array.from({ length: sure }, (_, i) => i + 1), sure + 1 + Math.floor(random() * (last - sure))];
    const found = (await Promise.all(languages.flatMap((language) => pages.map((page) => provider.discoverForDecider(kind, { ...filter, language, page }))))).flat();
    const unique = [...new Map(found.map((t) => [t.externalId, t])).values()].filter((t) => t.posterPath);
    let fitting = kind === 'movie' ? await keepLength(provider, unique, filter) : unique;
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
  const results: ProviderTitle[] = [];
  for (;;) {
    const found = await Promise.all(kinds.map((kind) => findKind(kind, relaxed)));
    const fresh = (list: ProviderTitle[]) => shuffle(list.filter((t) => !seen.has(keyOf(t))), random);
    // What fitted better stays in front.
    results.push(...interleave(found.map(fresh)));
    results.forEach((t) => seen.add(keyOf(t)));
    if (results.length >= ENOUGH || relaxed.length >= canRelax.length) break;
    relaxed.push(canRelax[relaxed.length]);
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
 * TMDB's search by length lets some longer films through, so each film's own
 * length is checked. One TMDB doesn't know the length of stays.
 */
async function keepLength(provider: DecideProvider, films: ProviderTitle[], limit: Pick<DecideFilter, 'minMinutes' | 'maxMinutes'>): Promise<ProviderTitle[]> {
  const { minMinutes, maxMinutes } = limit;
  if (!minMinutes && !maxMinutes) return films;
  const minutes = await Promise.all(films.map((t) => provider.getTitle('movie', t.externalId).then((d) => d.runtimeMinutes, () => undefined)));
  return films.filter((_, i) => {
    const m = minutes[i];
    return !m || (m >= (minMinutes ?? 0) && m <= (maxMinutes ?? Infinity));
  });
}

/** Takes turns between the lists, so "either" mixes films and shows. */
function interleave<T>(lists: T[][]): T[] {
  const longest = Math.max(0, ...lists.map((l) => l.length));
  return Array.from({ length: longest }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]] : []))).flat();
}

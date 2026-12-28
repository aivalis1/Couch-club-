import type { SearchResult } from './catalog';
import { fromSearchResult, refKey, type PickTitle } from './watch';

// "What to watch?": a few quick questions, then a few "this or that" rounds
// between real titles, then one pick. Everything here is plain logic; the
// screen is app/decide.tsx and the titles come from the decide function.

export interface Option<V extends string = string> {
  value: V;
  label: string;
  /** An Ionicons name. */
  icon: string;
}

export interface Answers {
  kind: 'movie' | 'show' | 'any';
  mood: string;
  length: 'short' | 'long' | 'any';
  era: 'new' | 'classic' | 'any';
}

// Keep the values in step with supabase/functions/_shared/decide.ts MOOD_RULES.
export const MOODS: (Option & { why: string })[] = [
  { value: 'laugh', label: 'Make me laugh', icon: 'happy-outline', why: 'You wanted a laugh' },
  { value: 'guessing', label: 'Keep me guessing', icon: 'search-outline', why: 'You wanted to be kept guessing' },
  { value: 'action', label: 'Get my heart racing', icon: 'flash-outline', why: 'You wanted your heart racing' },
  { value: 'scare', label: 'Scare me', icon: 'skull-outline', why: 'You wanted a scare' },
  { value: 'romance', label: 'Something romantic', icon: 'heart-outline', why: 'You wanted something romantic' },
  { value: 'world', label: 'Take me to another world', icon: 'planet-outline', why: 'You wanted another world' },
  { value: 'drama', label: 'A gripping drama', icon: 'film-outline', why: 'You wanted a gripping drama' },
  { value: 'learn', label: 'Teach me something', icon: 'bulb-outline', why: 'You wanted to learn something' },
  { value: 'family', label: 'For the whole family', icon: 'people-outline', why: 'You wanted something for the whole family' },
  { value: 'surprise', label: 'Surprise me', icon: 'dice-outline', why: 'You wanted a surprise' },
];

export type Question = {
  [K in keyof Answers]: { key: K; title: string; options: Option<Answers[K]>[] };
}[keyof Answers];

/** The questions in order. How long means different things for a film and a show, so it follows the first answer. */
export function questionsFor(kind: Answers['kind'] | undefined): Question[] {
  const [short, long] =
    kind === 'movie'
      ? ['Under 1 hour 40', 'Two hours or more']
      : kind === 'show'
        ? ['Quick episodes', 'Full-length episodes']
        : ['Something short', "I've got all night"];
  return [
    {
      key: 'kind',
      title: 'What are we watching?',
      options: [
        { value: 'movie', label: 'A movie', icon: 'film-outline' },
        { value: 'show', label: 'A show', icon: 'tv-outline' },
        { value: 'any', label: 'Either', icon: 'shuffle-outline' },
      ],
    },
    { key: 'mood', title: "What are you in the mood for?", options: MOODS },
    {
      key: 'length',
      title: 'How much time have you got?',
      options: [
        { value: 'short', label: short, icon: 'timer-outline' },
        { value: 'long', label: long, icon: 'moon-outline' },
        { value: 'any', label: "Doesn't matter", icon: 'infinite-outline' },
      ],
    },
    {
      key: 'era',
      title: 'New or classic?',
      options: [
        { value: 'new', label: 'Something new', icon: 'sparkles-outline' },
        { value: 'classic', label: 'A classic', icon: 'time-outline' },
        { value: 'any', label: "Doesn't matter", icon: 'infinite-outline' },
      ],
    },
  ];
}

/** "Just pick for me": no questions, no rounds. */
export const ANYTHING: Answers = { kind: 'any', mood: 'surprise', length: 'any', era: 'any' };

export interface DecideTitle extends PickTitle {
  genreIds: number[];
  /** It's on the person's Watchlist. */
  saved: boolean;
  /** Fits every answer, with nothing let go. */
  fits: boolean;
}

export type DecideResult = SearchResult & { genreIds?: number[]; fits?: boolean };

const POOL = 60;
/** With fewer titles than this, some they were shown lately come back, then some that don't fit every answer. */
export const FRESH_ENOUGH = 16;

/**
 * The titles in play, shuffled so asking again isn't the same evening twice.
 * Leaves out what they've seen, loved, started or turned down, and what was
 * shown here lately (`shown`, oldest first) while enough else remains. Titles
 * that don't fit every answer only fill up a short list.
 */
export function buildPool(results: DecideResult[], skip: Set<string>, saved: Set<string>, shown: string[] = [], random: () => number = Math.random): DecideTitle[] {
  const open = results.filter((r) => !skip.has(refKey(r)));
  const lately = new Map(shown.map((key, i) => [key, i]));
  const fits = (r: DecideResult) => r.fits !== false;
  const fresh = open.filter((r) => !lately.has(refKey(r)));
  // Longest ago first.
  const again = open.filter((r) => lately.has(refKey(r))).sort((a, b) => lately.get(refKey(a))! - lately.get(refKey(b))!);
  const picked = fresh.filter(fits);
  for (const more of [again.filter(fits), fresh.filter((r) => !fits(r)), again.filter((r) => !fits(r))]) picked.push(...more.slice(0, Math.max(0, FRESH_ENOUGH - picked.length)));
  const pool = picked
    .slice(0, POOL)
    .map((r) => ({ ...fromSearchResult(r), genreIds: r.genreIds ?? [], saved: saved.has(refKey(r)), fits: fits(r) }));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export type Pair = [DecideTitle, DecideTitle];
/** One finished "this or that" round. No winner means "neither". */
export interface Round {
  pair: Pair;
  winner?: DecideTitle;
}

export const ROUNDS = 3;

/** What a title is like, for comparing two: its genres, and film or show. */
const traits = (t: DecideTitle): string[] => [...t.genreIds.map(String), t.kind];

/** The titles best first, given the rounds so far. Titles turned down with "neither" are gone. */
export function rank(pool: DecideTitle[], rounds: Round[]): DecideTitle[] {
  const taste = new Map<string, number>();
  const bonus = new Map<string, number>();
  const gone = new Set<string>();
  const add = (map: Map<string, number>, key: string, n: number) => map.set(key, (map.get(key) ?? 0) + n);
  for (const { pair, winner } of rounds) {
    if (!winner) {
      pair.forEach((t) => gone.add(refKey(t)));
      continue;
    }
    const loser = pair.find((t) => refKey(t) !== refKey(winner))!;
    // Only what sets them apart says anything about the choice.
    const won = new Set(traits(winner));
    const lost = new Set(traits(loser));
    for (const x of won) if (!lost.has(x)) add(taste, x, 1);
    for (const x of lost) if (!won.has(x)) add(taste, x, -1);
    add(bonus, refKey(winner), 2);
    add(bonus, refKey(loser), -4);
  }
  const score = (t: DecideTitle) => {
    const all = traits(t);
    // Averaged, so a title with a long list of genres doesn't win on that alone.
    const fit = all.reduce((sum, x) => sum + (taste.get(x) ?? 0), 0) / Math.sqrt(all.length);
    return fit + (bonus.get(refKey(t)) ?? 0) + (t.saved ? 0.75 : 0) - (t.fits ? 0 : 10);
  };
  return pool
    .filter((t) => !gone.has(refKey(t)))
    .map((t, i) => ({ t, i, s: score(t) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.t);
}

/**
 * The next two titles to choose between: the best one not shown yet, against
 * a good one that is as different from it as possible, so each choice says
 * the most. Undefined when the rounds are over or there are too few titles.
 */
export function nextPair(pool: DecideTitle[], rounds: Round[]): Pair | undefined {
  if (rounds.length >= ROUNDS) return undefined;
  const shown = new Set(rounds.flatMap((r) => r.pair.map(refKey)));
  const [first, ...others] = rank(pool, rounds).filter((t) => !shown.has(refKey(t)));
  if (!first || !others.length) return undefined;
  const mine = new Set(traits(first));
  const alike = (t: DecideTitle) => {
    const theirs = traits(t);
    const both = theirs.filter((x) => mine.has(x)).length;
    return both / (mine.size + theirs.length - both);
  };
  // One that fits every answer, if there is one.
  const fitting = others.filter((t) => t.fits);
  const rival = (fitting.length ? fitting : others).slice(0, 8).reduce((best, t) => (alike(t) < alike(best) ? t : best));
  return [first, rival];
}

/** "You wanted a laugh, and you picked it over Airplane!" */
export function whyPick(pick: DecideTitle, answers: Answers, rounds: Round[]): string {
  const end = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
  const wanted = MOODS.find((m) => m.value === answers.mood)?.why ?? 'It fits what you asked for';
  const won = rounds.find((r) => r.winner && refKey(r.winner) === refKey(pick));
  if (won) return end(`${wanted}, and you picked it over ${won.pair.find((t) => refKey(t) !== refKey(pick))!.name}`);
  if (pick.saved) return `${wanted}, and it's on your Watchlist.`;
  const last = [...rounds].reverse().find((r) => r.winner)?.winner;
  return last ? end(`${wanted}, and you liked the look of ${last.name}`) : `${wanted}.`;
}

export type Relaxed = 'length' | 'era' | 'services';

/** Says what the search had to let go of, or nothing when everything fitted. */
export function relaxedNote(relaxed: Relaxed[]): string | undefined {
  const words: Record<Relaxed, string> = { length: 'other lengths', era: 'other years', services: 'apps you may not have' };
  const parts = relaxed.map((r) => words[r]).filter(Boolean);
  if (!parts.length) return undefined;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `Not much fitted exactly, so this includes ${list}.`;
}

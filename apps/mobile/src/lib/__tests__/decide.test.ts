import { ANYTHING, FRESH_ENOUGH, ROUNDS, buildPool, nextPair, questionsFor, rank, relaxedNote, whyPick, type Answers, type DecideTitle, type Round } from '../decide';
import { addShown, MAX_SHOWN } from '../decideShown';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('../auth', () => ({ useAuth: jest.fn() }));

const t = (id: string, genreIds: number[], more: Partial<DecideTitle> = {}): DecideTitle => ({ kind: 'movie', externalId: id, name: id, genreIds, saved: false, fits: true, ...more });
const ids = (list: DecideTitle[]) => list.map((x) => x.externalId);
const answers: Answers = { kind: 'movie', mood: 'laugh', length: 'any', era: 'any' };

test('how long is asked in episodes for a show', () => {
  const labels = (k: Answers['kind']) => questionsFor(k)[2].options.map((o) => o.label);
  expect(labels('show')).toContain('Quick episodes');
  expect(labels('movie')).toContain('Under 1 hour 40');
});

test('the pool leaves out what they have seen and marks what they saved', () => {
  const results = ['1', '2', '3'].map((externalId) => ({ provider: 'tmdb', kind: 'movie' as const, externalId, name: externalId, genreIds: [35] }));
  const pool = buildPool(results, new Set(['movie:1']), new Set(['movie:3']), [], () => 0.999);
  expect(pool.map((p) => [p.externalId, p.saved])).toEqual([['2', false], ['3', true]]);
});

test('titles shown lately stay away until too few others are left', () => {
  const results = (n: number) => Array.from({ length: n }, (_, i) => ({ provider: 'tmdb', kind: 'movie' as const, externalId: `${i}`, name: `${i}` }));
  const shown = ['movie:1', 'movie:0'];
  const pool = (n: number) => ids(buildPool(results(n), new Set(), new Set(), shown));
  expect(pool(FRESH_ENOUGH + 2)).toHaveLength(FRESH_ENOUGH);
  expect(pool(FRESH_ENOUGH + 2)).not.toContain('1');
  // One short: the one shown longest ago comes back.
  expect(pool(FRESH_ENOUGH + 1)).toContain('1');
  expect(pool(FRESH_ENOUGH + 1)).not.toContain('0');
  expect(pool(3)).toHaveLength(3);
});

test('titles that miss an answer only fill up a short list, and come last', () => {
  const results = (fitting: number) => Array.from({ length: 40 }, (_, i) => ({ provider: 'tmdb', kind: 'movie' as const, externalId: `${i}`, name: `${i}`, fits: i < fitting }));
  expect(buildPool(results(20), new Set(), new Set()).every((p) => p.fits)).toBe(true);
  const short = buildPool(results(3), new Set(), new Set());
  expect(short).toHaveLength(FRESH_ENOUGH);
  expect(rank(short, []).slice(0, 4).map((p) => p.fits)).toEqual([true, true, true, false]);
  expect(nextPair(short, [])!.every((p) => p.fits)).toBe(true);
});

test('what was shown last is kept last, once', () => {
  expect(addShown(['a', 'b', 'c'], ['a'])).toEqual(['b', 'c', 'a']);
  expect(addShown(Array.from({ length: MAX_SHOWN }, (_, i) => `${i}`), ['x'])).toHaveLength(MAX_SHOWN);
});

describe('this or that', () => {
  const pool = [t('a', [35, 28]), t('b', [35, 28]), t('c', [35, 10749]), t('d', [35, 28]), t('e', [35, 10749]), t('f', [35, 28]), t('g', [35])];

  it('pairs titles that differ', () => {
    expect(ids(nextPair(pool, [])!)).toEqual(['a', 'c']);
  });
  it('learns from the choice and never shows a title twice', () => {
    const rounds: Round[] = [{ pair: [pool[0], pool[2]], winner: pool[2] }];
    const next = nextPair(pool, rounds)!;
    expect(next[0].externalId).toBe('e'); // the other romantic one
    expect(ids(next)).not.toContain('a');
    expect(rank(pool, rounds)[0].externalId).toBe('c');
    expect(ids(rank(pool, rounds)).pop()).toBe('a');
  });
  it('neither drops both', () => {
    const rounds: Round[] = [{ pair: [pool[0], pool[2]] }];
    expect(ids(rank(pool, rounds))).toEqual(['b', 'd', 'e', 'f', 'g']);
  });
  it('ends after the last round, or when titles run out', () => {
    const round: Round = { pair: [pool[0], pool[2]], winner: pool[0] };
    expect(nextPair(pool, Array(ROUNDS).fill(round))).toBeUndefined();
    expect(nextPair(pool.slice(0, 1), [])).toBeUndefined();
    expect(nextPair([], [])).toBeUndefined();
  });
  it('leans towards the Watchlist', () => {
    expect(rank([t('x', [35]), t('y', [35], { saved: true })], [])[0].externalId).toBe('y');
  });
});

test('says why it picked a title', () => {
  const a = t('Clue', [35]);
  const b = t('Airplane!', [35]);
  expect(whyPick(a, answers, [{ pair: [a, b], winner: a }])).toBe('You wanted a laugh, and you picked it over Airplane!');
  expect(whyPick(t('Z', [35], { saved: true }), answers, [])).toBe("You wanted a laugh, and it's on your Watchlist.");
  expect(whyPick(a, ANYTHING, [])).toBe('You wanted a surprise.');
});

test('says what the search let go of', () => {
  expect(relaxedNote([])).toBeUndefined();
  expect(relaxedNote(['length'])).toBe('Not much fitted exactly, so this includes other lengths.');
  expect(relaxedNote(['length', 'era', 'services'])).toBe('Not much fitted exactly, so this includes other lengths, other years and apps you may not have.');
});

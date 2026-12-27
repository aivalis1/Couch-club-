// The Watch tab's picks, kept free of Deno and HTTP so they can be tested.
import type { DiscoveryProvider, ProviderTitle, TitleKind } from './providers/types.ts';
import { inLanguages, parseCountry, rowLanguages } from './languages.ts';
import { inferTopic, namedKinds, namedTopics, onTopic, type Topic, topicGenres, withinTopic } from './topics.ts';

export interface TitleRef {
  kind: TitleKind;
  externalId: string;
}

const refKey = (t: TitleRef) => `${t.kind}:${t.externalId}`;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

function parseRef(v: unknown): TitleRef | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { kind, externalId } = v as Record<string, unknown>;
  if (kind !== 'movie' && kind !== 'show') return undefined;
  if (typeof externalId !== 'string' || !ID.test(externalId)) return undefined;
  return { kind, externalId };
}

function parseRefs(v: unknown, max: number): TitleRef[] {
  return Array.isArray(v) ? v.slice(0, max).map(parseRef).filter((r): r is TitleRef => !!r) : [];
}

export interface SuggestionsRequest {
  /** The titles the person loved for this row. */
  seeds: TitleRef[];
  /** Titles to leave out: the seeds, and anything marked "Not for me". */
  exclude: TitleRef[];
  /**
   * Picks the row has already shown, from earlier taps of Refresh. They are
   * left out too, and once the loved titles run dry, their own
   * recommendations keep the row going.
   */
  shown?: TitleRef[];
  /** 0 for the row's first picks; 1, 2, ... for each tap of Refresh. */
  round?: number;
  /**
   * The person's date, YYYY-MM-DD. When it's there, the first picks are a
   * fresh mix for that day instead of the same list every time.
   */
  day?: string;
  /** Titles friends loved lately. Any that fit the row come first. */
  friendLoved?: TitleRef[];
  /** The row's name and its chip, which say what it's about ("Nature"). */
  name?: string;
  chip?: string;
  /** Where the person is, for the languages their picks come in. */
  country?: string;
}

/** How many times Refresh can dig deeper before it starts over. */
export const MAX_ROUND = 20;

export function parseSuggestionsRequest(body: unknown): SuggestionsRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const seeds = parseRefs(b.seeds, 12);
  if (!seeds.length) return undefined;
  const round = typeof b.round === 'number' && Number.isFinite(b.round) ? Math.min(MAX_ROUND, Math.max(0, Math.floor(b.round))) : 0;
  const day = typeof b.day === 'string' && DAY.test(b.day) && !Number.isNaN(Date.parse(b.day)) ? b.day : undefined;
  return { seeds, exclude: parseRefs(b.exclude, 500), shown: parseRefs(b.shown, 300), round, day, friendLoved: parseRefs(b.friendLoved, 100), name: label(b.name), chip: label(b.chip), country: parseCountry(b.country) };
}

const label = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Watch-next picks for a row: TMDB's recommendations for each loved title,
 * merged so a title recommended by several of them, or near the top of a
 * list, comes first. Seeds, excluded and already shown titles never come back.
 *
 * Picks stay on the row's theme (see rowTheme), so a Horror row only gets
 * horror, and on its topic (see topics.ts), so a Nature row of documentaries
 * only gets ones about nature; titles tagged with the topic fill it up. With
 * a day, the first picks are that day's mix (see dailyMix) from two pages per
 * loved title: most of the row stays, a few new picks rotate in.
 *
 * On a refresh (round 1 and up) it reads two pages per loved title instead
 * of one, and if that still leaves too few new picks, it follows the
 * recommendations of the picks shown so far (best first), so the row can
 * keep going well past what the loved titles alone point to.
 */
export async function rowSuggestions(provider: DiscoveryProvider, req: SuggestionsRequest, limit = 20): Promise<ProviderTitle[]> {
  const round = req.round ?? 0;
  const shown = req.shown ?? [];
  const skip = new Set([...req.seeds, ...req.exclude, ...shown].map(refKey));
  const scored = new Map<string, { title: ProviderTitle; score: number }>();
  let languages: string[] | undefined;
  const add = (lists: ProviderTitle[][], weight: number, offset = 0, into = scored) => {
    for (const list of lists) {
      list.forEach((title, rank) => {
        const key = refKey(title);
        if (skip.has(key) || !inLanguages(title, languages)) return;
        const entry = into.get(key) ?? { title, score: 0 };
        entry.score += weight / (offset + rank + 3);
        into.set(key, entry);
      });
    }
  };
  const salt = req.seeds.map(refKey).sort().join(',');
  const friends = new Set((req.friendLoved ?? []).map(refKey));
  const fetchAll = (refs: TitleRef[], page: number) =>
    Promise.all(refs.map((s) => provider.recommendations(s.kind, s.externalId, page).catch(() => [] as ProviderTitle[])));

  // What the row is about, from its loved titles' genres, fetched alongside the first page.
  const [first, seedDetails] = await Promise.all([
    fetchAll(req.seeds, 1),
    Promise.all(req.seeds.map((s) => provider.getDetails(s.kind, s.externalId, 'US').catch(() => undefined))),
  ]);
  const known = seedDetails.flatMap((d) => (d ? [d] : []));
  const theme = rowTheme(known);
  languages = rowLanguages(`${req.name ?? ''} ${req.chip ?? ''}`, req.country ?? 'US', known);
  const topics = req.name || req.chip ? namedTopics(req.name, req.chip) : inferTopic(known.map((d) => ({ title: d, keywords: d.keywords ?? [] })));
  if (topics.length) {
    add(first, 1);
    if (round > 0 || req.day) add(await fetchAll(req.seeds, 2), 1, 20);
    if (round > 0 && shown.length) add(await fetchAll(hopFrom(shown, round), 1), 0.5);
    // A plain genre row ("Comedy") has films and shows, unless its name says which.
    const said = namedKinds(req.name);
    const plain = topics.some((t) => t.genre) && !said.length;
    const kinds = [...new Set<TitleKind>([...said, ...(plain ? (['movie', 'show'] as const) : req.seeds.map((s) => s.kind))])];
    const pool = await topicPool(provider, topics, theme, kinds, [...scored.values()], skip, round, languages);
    if (pool.length || round > 0) {
      return round === 0 && req.day
        ? dailyMix(pool, req.day, salt, friends, limit)
        : pool.sort((a, b) => b.score - a.score || b.title.popularity - a.title.popularity).slice(0, limit).map((e) => e.title);
    }
    // Nothing at all on the topic: better the genre's picks than an empty row.
    scored.clear();
  }
  // Only candidates on the row's theme count; recommendations stray (a horror film's include comedies).
  // Off-theme titles are kept aside, only for a row that would otherwise be nearly empty.
  const offTheme = new Map<string, { title: ProviderTitle; score: number }>();
  const addThemed = (lists: ProviderTitle[][], weight: number, offset = 0) => {
    add(lists.map((l) => l.filter((t) => fitsTheme(t, theme))), weight, offset);
    add(lists.map((l) => l.filter((t) => !fitsTheme(t, theme))), weight, offset, offTheme);
  };
  addThemed(first, 1);
  const themed = (): { title: ProviderTitle; score: number }[] =>
    scored.size >= MIN_ON_THEME ? [...scored.values()] : [...scored.values(), ...offTheme.values()];
  if (round === 0 && req.day) {
    // A bigger pool to choose each day's mix from: page 2 for each loved
    // title, and with only a few loved titles, what the best picks point to.
    addThemed(await fetchAll(req.seeds, 2), 1, 20);
    if (req.seeds.length < 4) {
      const best = [...scored.values()].sort((a, b) => b.score - a.score).slice(0, HOP).map((e) => e.title);
      addThemed(await fetchAll(best, 1), 0.4);
    }
    return dailyMix(themed(), req.day, salt, friends, limit);
  }
  if (round > 0) {
    // Page 2 ranks below page 1, so its titles count for less.
    const second = await fetchAll(req.seeds, 2);
    addThemed(second, 1, 20);
    if (scored.size < limit && shown.length) {
      // Next hop: what the earlier picks point to. Each refresh moves a few further along.
      addThemed(await fetchAll(hopFrom(shown, round), 1), 0.5);
    }
  }
  return themed()
    .sort((a, b) => b.score - a.score || b.title.popularity - a.title.popularity)
    .slice(0, limit)
    .map((e) => e.title);
}

/** The earlier picks one refresh follows; each refresh moves a few further along. */
function hopFrom(shown: TitleRef[], round: number): TitleRef[] {
  const start = ((round - 1) * HOP) % shown.length;
  return [...shown.slice(start), ...shown.slice(0, start)].slice(0, HOP);
}

type Scored = { title: ProviderTitle; score: number };

/** How many titles a topic row picks from, and how many it looks up keywords for to get there. */
const TOPIC_POOL = 40;
const TOPIC_CHECKS = 40;

/**
 * The titles a row on one or more topics can show: recommendations that are
 * on every topic, then popular titles the provider tags with it. What a title
 * is about is read from its name and description, and for the best of the
 * rest, from its keywords. A title that can't be checked is left out.
 */
async function topicPool(
  provider: DiscoveryProvider,
  topics: Topic[],
  theme: RowTheme,
  kinds: TitleKind[],
  recommended: Scored[],
  skip: Set<string>,
  round: number,
  languages: string[] | undefined,
): Promise<Scored[]> {
  // Only telling genres hold here: the topic says more than Comedy or Drama do.
  // A row named for a genre goes by that genre: two documentaries about comedians don't make Comedy a documentary row.
  const byGenre = topics.some((t) => t.genre) && topics.every((t) => t.genre && !t.keepsTheme);
  const telling = (kind: TitleKind): number[] => {
    if (byGenre) return [];
    const rule = theme[kind];
    const ids = rule ? ('all' in rule ? rule.all : rule.any) : [];
    return ids.filter((id) => !BROAD.has(id));
  };
  const required = (kind: TitleKind): RowTheme[TitleKind] => {
    const own = telling(kind);
    if (own.length) return theme[kind] && 'all' in theme[kind]! ? { all: own } : { any: own };
    // A row with shows to go on but no telling films (or the reverse) borrows the other's.
    const other = theme[kind] ? [] : telling(kind === 'movie' ? 'show' : 'movie').filter((id) => BOTH_KINDS.has(id));
    return other.length ? { all: other } : undefined;
  };
  const rules: RowTheme = { movie: required('movie'), show: required('show') };
  const allowed = (t: ProviderTitle) => fitsTheme(t, rules) && topics.every((topic) => withinTopic(t, topic));

  const pool = new Map<string, Scored>();
  const unsure: Scored[] = [];
  for (const e of recommended.filter((r) => allowed(r.title)).sort((a, b) => b.score - a.score)) {
    if (topics.every((topic) => onTopic(e.title, topic))) pool.set(refKey(e.title), e);
    else unsure.push(e);
  }

  // Popular titles tagged with the topic, a page further on each refresh.
  const discovered = new Map<string, Scored>();
  if (provider.discoverTopic) {
    // The two pages overlap from one refresh to the next, as a row shows only some of what it finds.
    const start = Math.max(1, round);
    const found = await Promise.all(
      kinds.map((kind) => {
        const rule = rules[kind];
        return discoverOn(provider, topics, kind, rule && 'all' in rule ? rule.all : [], [start, start + 1], languages);
      }),
    );
    for (const { title, rank, sure } of found.flat()) {
      const key = refKey(title);
      if (skip.has(key) || !allowed(title)) continue;
      const e = { title, score: 0.5 / (rank + 6) };
      const already = pool.get(key);
      if (already) already.score += e.score;
      else if (sure) discovered.set(key, e);
      else unsure.push(e);
    }
  }

  // Recommendations whose description doesn't settle it: ask for their keywords, best first.
  if (provider.titleKeywords) {
    const ask = unsure.filter((e) => !discovered.has(refKey(e.title))).slice(0, TOPIC_CHECKS);
    for (let i = 0; i < ask.length && pool.size < TOPIC_POOL; i += 20) {
      const part = ask.slice(i, i + 20);
      const words = await Promise.all(part.map((e) => provider.titleKeywords!(e.title.kind, e.title.externalId).catch(() => [] as string[])));
      part.forEach((e, j) => {
        if (topics.every((topic) => onTopic(e.title, topic, words[j]))) pool.set(refKey(e.title), e);
      });
    }
  }
  // A recommendation that the topic's own list also has counts for both.
  for (const e of unsure) {
    const d = discovered.get(refKey(e.title));
    if (d) d.score += e.score;
  }
  for (const [key, e] of discovered) if (!pool.has(key)) pool.set(key, e);
  return [...pool.values()];
}

/**
 * Popular titles of one kind on every topic, best first. TMDB looks them up by
 * the first topic with keywords and by the topics' genres; `sure` says
 * whether that settles it, or a title's own keywords still need a look.
 */
async function discoverOn(
  provider: DiscoveryProvider,
  topics: Topic[],
  kind: TitleKind,
  genres: number[],
  pages: number[],
  languages: string[] | undefined,
): Promise<{ title: ProviderTitle; rank: number; sure: boolean }[]> {
  const lead = topics.find((t) => !t.genre?.[kind] && t.search.length);
  const found = await Promise.all(
    (lead?.search ?? []).map((q) =>
      provider.searchKeywords(q).then((ks) => ks.find((k) => k.name.toLowerCase() === q)).catch(() => undefined),
    ),
  );
  const ids = found.flatMap((k) => (k ? [k.id] : []));
  // The topic's words aren't keywords there: its genres alone would bring back anything.
  if (lead && !ids.length) return [];
  const must = [...new Set([...genres, ...topicGenres(topics, kind)])];
  const lists = await Promise.all(
    (languages ?? [undefined]).flatMap((language) =>
      pages.map((page) =>
        provider.discoverTopic!(kind, ids, must, page, language)
          .then((l) => l.map((title, i) => ({ title, rank: (page - pages[0]) * 20 + i })))
          .catch(() => []),
      ),
    ),
  );
  return lists
    .flat()
    .filter(({ title }) => inLanguages(title, languages))
    .map((e) => ({ ...e, sure: topics.every((t) => t === lead || onTopic(e.title, t)) }));
}

/** Genres with one TMDB id for films and shows: Documentary, Animation, Family, Western. */
const BOTH_KINDS = new Set([99, 16, 10751, 37]);

/** Below this many on-theme picks, off-theme ones fill the rest of the row, after them. */
const MIN_ON_THEME = 6;

// Genres too broad to say what a row is about on their own (TMDB ids):
// Action, Adventure, Comedy, Crime, Drama, Mystery, Romance, Thriller, and
// the TV ones Action & Adventure.
const BROAD = new Set([28, 12, 35, 80, 18, 9648, 10749, 53, 10759]);

/**
 * What a row is about, for each kind: the genres every loved title of that
 * kind shares. If those include a telling genre (Horror, Sci-Fi, Animation...),
 * a pick must have all of the telling ones; otherwise any one of them. With
 * nothing shared, the genres at least half of them have, any one of them.
 */
export interface RowTheme {
  movie?: { all: number[] } | { any: number[] };
  show?: { all: number[] } | { any: number[] };
}

export function rowTheme(seeds: Pick<ProviderTitle, 'kind' | 'genreIds'>[]): RowTheme {
  const theme: RowTheme = {};
  for (const kind of ['movie', 'show'] as const) {
    const lists = seeds.filter((s) => s.kind === kind && s.genreIds?.length).map((s) => s.genreIds!);
    if (!lists.length) continue;
    const counts = new Map<number, number>();
    for (const ids of lists) for (const id of new Set(ids)) counts.set(id, (counts.get(id) ?? 0) + 1);
    const shared = [...counts].filter(([, n]) => n === lists.length).map(([id]) => id);
    const telling = shared.filter((id) => !BROAD.has(id));
    if (telling.length) theme[kind] = { all: telling };
    else if (shared.length) theme[kind] = { any: shared };
    else {
      const most = [...counts].filter(([, n]) => n * 2 >= lists.length).map(([id]) => id);
      if (most.length) theme[kind] = { any: most };
    }
  }
  return theme;
}

/** Whether a title fits the row's theme. A title or kind with nothing to go on fits. */
export function fitsTheme(t: Pick<ProviderTitle, 'kind' | 'genreIds'>, theme: RowTheme): boolean {
  const rule = theme[t.kind];
  if (!rule || !t.genreIds?.length) return true;
  const ids = new Set(t.genreIds);
  return 'all' in rule ? rule.all.every((id) => ids.has(id)) : rule.any.some((id) => ids.has(id));
}

/** How many earlier picks a refresh follows when the loved titles run dry. */
const HOP = 6;

/** A number from 0 to 1 that's always the same for the same text. */
function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Mix the bits well, as nearly identical texts differ only at the end.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return ((h >>> 0) + 0.5) / 4294967296;
}

/** How many of a row's titles swap out for new picks each day. */
export const DAILY_NEW = 5;

/**
 * One day's picks for a row, from a pool of scored candidates. Most of the
 * row stays put (its best matches, best first); each day a few of them rest
 * and the same number of new picks from further down the pool take their
 * places, spread through the front of the row. The same day gives the same
 * row on every device.
 *
 * New picks favour titles friends loved, then releases from this year or
 * last, then a draw where better matches are likelier. A title friends loved
 * never rests, and the top three never do either.
 */
export function dailyMix(
  pool: { title: ProviderTitle; score: number }[],
  day: string,
  salt: string,
  friendLoved: Set<string>,
  limit = 20,
  favourNew = true,
): ProviderTitle[] {
  const d = Math.floor(Date.parse(day) / 86_400_000);
  const year = Number(day.slice(0, 4));
  const isNew = (t: ProviderTitle) => favourNew && !!t.year && t.year >= year - 1;
  const loved = (t: ProviderTitle) => friendLoved.has(refKey(t));
  const weight = (e: { title: ProviderTitle; score: number }) => Math.max(e.score, 1e-6) * (isNew(e.title) ? 2 : 1);
  const dice = (e: { title: ProviderTitle }, what: string) => unit(`${salt}|${what}|${d}|${refKey(e.title)}`);
  const ranked = [...pool].sort((a, b) => weight(b) - weight(a) || b.title.popularity - a.title.popularity);
  const base = ranked.slice(0, limit);
  // Weighted draw without repeats: the biggest u^(1/w) wins. Friends' loves, then new releases, go first.
  const tier = (e: { title: ProviderTitle }) => (loved(e.title) ? 0 : isNew(e.title) ? 1 : 2);
  const extras = ranked
    .slice(limit)
    .map((e) => ({ e, k: Math.log(dice(e, 'new')) / weight(e) }))
    .sort((a, b) => tier(a.e) - tier(b.e) || b.k - a.k)
    .map(({ e }) => e);
  const n = Math.min(DAILY_NEW, extras.length);
  const resting = new Set(
    base
      .slice(3)
      .filter((e) => !loved(e.title))
      .sort((a, b) => dice(a, 'rest') - dice(b, 'rest'))
      .slice(0, n)
      .map((e) => refKey(e.title)),
  );
  const stay = base.filter((e) => !resting.has(refKey(e.title)));
  const fresh = extras.slice(0, base.length - stay.length);
  // New picks at every other spot near the front, so they're easy to spot.
  const out: ProviderTitle[] = [];
  let i = 0;
  let j = 0;
  while (out.length < limit && (i < stay.length || j < fresh.length)) {
    if (j < fresh.length && (out.length % 2 === 1 || i >= stay.length)) out.push(fresh[j++].title);
    else out.push(stay[i++].title);
  }
  return out;
}

/**
 * A trending row for one day: keeps most of the top 20 in trending order and
 * swaps a few for titles from further down the list (see dailyMix).
 */
export function dailyTrending(list: ProviderTitle[], day: string, salt: string, limit = 20): ProviderTitle[] {
  return dailyMix(list.map((title, i) => ({ title, score: 1 / (i + 3) })), day, salt, new Set(), limit, false);
}

/** The person's date, YYYY-MM-DD, if the request has a valid one. */
export function parseDay(body: unknown): string | undefined {
  const day = body && typeof body === 'object' ? (body as Record<string, unknown>).day : undefined;
  return typeof day === 'string' && DAY.test(day) && !Number.isNaN(Date.parse(day)) ? day : undefined;
}

/** Trending: one row's next page (for its Refresh button), or undefined for both rows' first page. */
export function parseTrendingPage(body: unknown): { kind: TitleKind; page: number } | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const { kind, page } = body as Record<string, unknown>;
  if (kind !== 'movie' && kind !== 'show') return undefined;
  const n = typeof page === 'number' && Number.isFinite(page) ? Math.min(20, Math.max(1, Math.floor(page))) : 1;
  return { kind, page: n };
}

/**
 * Which services to narrow trending to, and where: the ids ticked under My
 * services and the person's country. No services means every service.
 */
export function parseTrendingFilter(body: unknown): { services: string[]; country: string } {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const services = Array.isArray(b.services)
    ? [...new Set(b.services.filter((s): s is string => typeof s === 'string' && /^[a-z0-9+]{1,30}$/.test(s)))].slice(0, 40)
    : [];
  return { services, country: parseCountry(b.country) };
}

/**
 * Trending on the person's services: this week's trending titles that are on
 * their services, in trending order, then what's popular and recent on their
 * services, so the row stays full. Each title once.
 */
export function trendingOnServices(trending: ProviderTitle[], onServices: ProviderTitle[], recentOnServices: ProviderTitle[]): ProviderTitle[] {
  const available = new Set(onServices.map(refKey));
  const seen = new Set<string>();
  const out: ProviderTitle[] = [];
  for (const t of [...trending.filter((t) => available.has(refKey(t))), ...recentOnServices]) {
    const key = refKey(t);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/**
 * Only the titles that really stream on one of these providers, checked one
 * by one (TMDB's discover can let through titles from other services), in
 * the same order. A title whose check fails is left out. Checks the first
 * `max`, `batch` at a time so TMDB isn't flooded.
 */
export async function keepStreamingOn(
  titles: ProviderTitle[],
  providerIds: number[],
  streamingOn: (t: ProviderTitle) => Promise<number[]>,
  max = 100,
  batch = 20,
): Promise<ProviderTitle[]> {
  const want = new Set(providerIds);
  const out: ProviderTitle[] = [];
  const list = titles.slice(0, max);
  for (let i = 0; i < list.length; i += batch) {
    const part = list.slice(i, i + batch);
    const ids = await Promise.all(part.map((t) => streamingOn(t).catch(() => [] as number[])));
    part.forEach((t, j) => {
      if (ids[j].some((id) => want.has(id))) out.push(t);
    });
  }
  return out;
}

export function parseStartersRequest(body: unknown): { theme: string; page: number; country: string } | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const { theme, page, country } = body as Record<string, unknown>;
  if (typeof theme !== 'string') return undefined;
  const clean = theme.trim().replace(/\s+/g, ' ').slice(0, 60);
  // "More ideas" asks for the next page; capped so it can't page forever.
  const n = typeof page === 'number' && Number.isFinite(page) ? Math.min(10, Math.max(1, Math.floor(page))) : 1;
  return clean.length >= 2 ? { theme: clean, page: n, country: parseCountry(country) } : undefined;
}

// Words that say nothing about what a row is about.
const FILLER = new Set(['and', 'the', 'of', 'for', 'a', 'an', 'my', 'shows', 'show', 'movies', 'movie', 'films', 'film', 'tv', 'series', 'stuff', 'good', 'best']);

/** The words of a row name worth searching keywords for: "Murder mysteries" -> ["murder mysteries", "murder", "mysteries"]. */
export function themeTerms(theme: string): string[] {
  const words = theme.toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 2 && !FILLER.has(w));
  const whole = words.join(' ');
  return [...new Set([whole, ...words].filter(Boolean))].slice(0, 4);
}

// Common ways people name a row, matched to TMDB's own singular keywords.
const singular = (w: string) => (w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/**
 * Titles that fit a row's theme, for the "which of these fit?" step, films
 * and shows alternating, in the person's languages unless the name asks for
 * others ("K-dramas"). A name that says a topic or genre ("Comedy") gets
 * popular titles on it; any other goes by the TMDB keywords matching it.
 */
export async function rowStarters(provider: DiscoveryProvider, theme: string, limit = 24, page = 1, country = 'US'): Promise<ProviderTitle[]> {
  const languages = rowLanguages(theme, country);
  const said = namedKinds(theme);
  const wants = (kind: TitleKind) => !said.length || said.includes(kind);
  const topics = namedTopics(theme);
  if (topics.length && provider.discoverTopic) {
    const on = async (kind: TitleKind) => {
      if (!wants(kind)) return [];
      const found = await discoverOn(provider, topics, kind, [], [page], languages);
      return found
        .filter((e) => e.sure && topics.every((t) => withinTopic(e.title, t)))
        .sort((a, b) => a.rank - b.rank)
        .map((e) => e.title);
    };
    const [shows, movies] = await Promise.all([on('show'), on('movie')]);
    if (shows.length || movies.length) return alternate(shows, movies, limit);
  }
  const terms = themeTerms(theme);
  const ids: number[] = [];
  for (const term of terms) {
    const found = await provider.searchKeywords(term).catch(() => []);
    const wanted = new Set([term, singular(term), term.split(' ').map(singular).join(' ')]);
    // Exact matches first; otherwise the first couple the provider suggests.
    const exact = found.filter((k) => wanted.has(k.name.toLowerCase()));
    for (const k of (exact.length ? exact : found.slice(0, 2)).slice(0, 2)) if (!ids.includes(k.id)) ids.push(k.id);
    if (ids.length >= 4) break;
  }
  if (!ids.length) return [];
  const tagged = async (kind: TitleKind) => {
    if (!wants(kind)) return [];
    // Two pages, as the languages leave some out.
    const lists = await Promise.all([page * 2 - 1, page * 2].map((p) => provider.discoverByKeywords(kind, ids, p).catch(() => [])));
    return lists.flat().filter((t) => inLanguages(t, languages));
  };
  const [shows, movies] = await Promise.all([tagged('show'), tagged('movie')]);
  return alternate(shows, movies, limit);
}

/** One from each in turn, each title once, up to the limit. */
function alternate(shows: ProviderTitle[], movies: ProviderTitle[], limit: number): ProviderTitle[] {
  const out = new Map<string, ProviderTitle>();
  for (let i = 0; i < shows.length || i < movies.length; i++) {
    for (const t of [shows[i], movies[i]]) if (t && !out.has(refKey(t))) out.set(refKey(t), t);
  }
  return [...out.values()].slice(0, limit);
}

export function parseDetailsRequest(body: unknown): (TitleRef & { country: string }) | undefined {
  const ref = parseRef(body);
  if (!ref) return undefined;
  return { ...ref, country: parseCountry((body as Record<string, unknown>).country) };
}

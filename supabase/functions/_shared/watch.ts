// The Watch tab's picks, kept free of Deno and HTTP so they can be tested.
import type { DiscoveryProvider, ProviderTitle, TitleKind } from './providers/types.ts';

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
}

/** How many times Refresh can dig deeper before it starts over. */
export const MAX_ROUND = 20;

export function parseSuggestionsRequest(body: unknown): SuggestionsRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const seeds = parseRefs(b.seeds, 12);
  if (!seeds.length) return undefined;
  const round = typeof b.round === 'number' && Number.isFinite(b.round) ? Math.min(MAX_ROUND, Math.max(0, Math.floor(b.round))) : 0;
  return { seeds, exclude: parseRefs(b.exclude, 500), shown: parseRefs(b.shown, 300), round };
}

/**
 * Watch-next picks for a row: TMDB's recommendations for each loved title,
 * merged so a title recommended by several of them, or near the top of a
 * list, comes first. Seeds, excluded and already shown titles never come back.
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
  const add = (lists: ProviderTitle[][], weight: number, offset = 0) => {
    for (const list of lists) {
      list.forEach((title, rank) => {
        const key = refKey(title);
        if (skip.has(key)) return;
        const entry = scored.get(key) ?? { title, score: 0 };
        entry.score += weight / (offset + rank + 3);
        scored.set(key, entry);
      });
    }
  };
  const fetchAll = (refs: TitleRef[], page: number) =>
    Promise.all(refs.map((s) => provider.recommendations(s.kind, s.externalId, page).catch(() => [] as ProviderTitle[])));

  add(await fetchAll(req.seeds, 1), 1);
  if (round > 0) {
    // Page 2 ranks below page 1, so its titles count for less.
    const second = await fetchAll(req.seeds, 2);
    add(second, 1, 20);
    if (scored.size < limit && shown.length) {
      // Next hop: what the earlier picks point to. Each refresh moves a few further along.
      const start = ((round - 1) * HOP) % shown.length;
      const hop = [...shown.slice(start), ...shown.slice(0, start)].slice(0, HOP);
      add(await fetchAll(hop, 1), 0.5);
    }
  }
  return [...scored.values()]
    .sort((a, b) => b.score - a.score || b.title.popularity - a.title.popularity)
    .slice(0, limit)
    .map((e) => e.title);
}

/** How many earlier picks a refresh follows when the loved titles run dry. */
const HOP = 6;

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
  const country = typeof b.country === 'string' && /^[A-Za-z]{2}$/.test(b.country) ? b.country.toUpperCase() : 'US';
  return { services, country };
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

export function parseStartersRequest(body: unknown): { theme: string; page: number } | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const { theme, page } = body as Record<string, unknown>;
  if (typeof theme !== 'string') return undefined;
  const clean = theme.trim().replace(/\s+/g, ' ').slice(0, 60);
  // "More ideas" asks for the next page; capped so it can't page forever.
  const n = typeof page === 'number' && Number.isFinite(page) ? Math.min(10, Math.max(1, Math.floor(page))) : 1;
  return clean.length >= 2 ? { theme: clean, page: n } : undefined;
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
 * Titles that fit a row's theme, for the "which of these fit?" step: finds
 * TMDB keywords that match the row name, then the most popular shows and
 * films tagged with them, alternating so both kinds show up.
 */
export async function rowStarters(provider: DiscoveryProvider, theme: string, limit = 24, page = 1): Promise<ProviderTitle[]> {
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
  const [shows, movies] = await Promise.all([
    provider.discoverByKeywords('show', ids, page).catch(() => []),
    provider.discoverByKeywords('movie', ids, page).catch(() => []),
  ]);
  const out: ProviderTitle[] = [];
  for (let i = 0; out.length < limit && (i < shows.length || i < movies.length); i++) {
    if (shows[i]) out.push(shows[i]);
    if (movies[i] && out.length < limit) out.push(movies[i]);
  }
  return out;
}

export function parseDetailsRequest(body: unknown): (TitleRef & { country: string }) | undefined {
  const ref = parseRef(body);
  if (!ref) return undefined;
  const country = (body as Record<string, unknown>).country;
  return { ...ref, country: typeof country === 'string' && /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : 'US' };
}

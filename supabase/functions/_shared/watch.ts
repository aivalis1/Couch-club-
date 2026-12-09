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
}

export function parseSuggestionsRequest(body: unknown): SuggestionsRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const seeds = parseRefs(b.seeds, 12);
  if (!seeds.length) return undefined;
  return { seeds, exclude: parseRefs(b.exclude, 500) };
}

/**
 * Watch-next picks for a row: TMDB's recommendations for each loved title,
 * merged so a title recommended by several of them, or near the top of a
 * list, comes first. Seeds and excluded titles never come back.
 */
export async function rowSuggestions(provider: DiscoveryProvider, req: SuggestionsRequest, limit = 20): Promise<ProviderTitle[]> {
  const skip = new Set([...req.seeds, ...req.exclude].map(refKey));
  const lists = await Promise.all(
    req.seeds.map((s) => provider.recommendations(s.kind, s.externalId).catch(() => [] as ProviderTitle[])),
  );
  const scored = new Map<string, { title: ProviderTitle; score: number }>();
  for (const list of lists) {
    list.forEach((title, rank) => {
      const key = refKey(title);
      if (skip.has(key)) return;
      const entry = scored.get(key) ?? { title, score: 0 };
      entry.score += 1 / (rank + 3);
      scored.set(key, entry);
    });
  }
  return [...scored.values()]
    .sort((a, b) => b.score - a.score || b.title.popularity - a.title.popularity)
    .slice(0, limit)
    .map((e) => e.title);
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
